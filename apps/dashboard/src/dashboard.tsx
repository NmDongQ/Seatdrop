import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Order, OrderStatus } from '@shared/types'
import { ApiError, createOrdersApi, type DashboardConfig, type StreamHandle, type StreamState } from './api'
import { armAlertSound, playAlertSound } from './audio'
import OrderCard, { orderCardId } from './order-card'
import styles from './dashboard.module.css'

type LaneId = 'pending' | 'progress' | 'ready'

const LANE_RENDER_LIMIT = 60
const HISTORY_RENDER_LIMIT = 30

const LANES: Array<{
  id: LaneId
  title: string
  description: string
  statuses: OrderStatus[]
}> = [
  { id: 'pending', title: '신규 주문', description: '확인하고 접수해 주세요', statuses: ['pending'] },
  {
    id: 'progress',
    title: '접수 · 준비',
    description: '접수됐거나 준비 중인 주문',
    statuses: ['accepted', 'preparing'],
  },
  { id: 'ready', title: '준비 완료', description: '러너에게 바로 전달할 주문', statuses: ['ready'] },
]

const STATUS_NOTICE: Record<OrderStatus, string> = {
  pending: '미접수',
  accepted: '접수됨',
  preparing: '준비 시작',
  ready: '준비 완료',
  completed: '전달 완료',
  rejected: '거절됨',
}

function timestamp(value: string): number {
  const parsed = Date.parse(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function sortOldestFirst(orders: Order[]): Order[] {
  return [...orders].sort((a, b) => timestamp(a.created_at) - timestamp(b.created_at))
}

function upsertOrder(current: Order[], incoming: Order): Order[] {
  const index = current.findIndex((order) => order.order_id === incoming.order_id)
  if (index === -1) return [...current, incoming]

  const existing = current[index]
  const existingUpdatedAt = timestamp(existing.updated_at)
  const incomingUpdatedAt = timestamp(incoming.updated_at)
  if (existingUpdatedAt && incomingUpdatedAt && incomingUpdatedAt < existingUpdatedAt) return current

  const next = [...current]
  next[index] = incoming
  return next
}

function mergeOrders(current: Order[], incoming: Order[]): Order[] {
  return incoming.reduce(upsertOrder, current)
}

function seatAnnouncement(order: Order): string {
  const { section, row, seat_no: seatNo } = order.seat
  if (section && !seatNo && (row === 'front' || row === 'middle' || row === 'rear')) {
    const zoneLabel = row === 'front' ? '앞쪽' : row === 'middle' ? '중간' : '뒤쪽'
    return `${section} 블록 ${zoneLabel}`
  }
  return [section && `${section}구역`, row && `${row}열`, seatNo && `${seatNo}번`]
    .filter(Boolean)
    .join(' ') || order.seat.raw || '좌석 미상'
}

function laneForStatus(status: OrderStatus): LaneId | null {
  if (status === 'pending') return 'pending'
  if (status === 'accepted' || status === 'preparing') return 'progress'
  if (status === 'ready') return 'ready'
  return null
}

function readableError(error: unknown): string {
  if (error instanceof ApiError && error.status === 409) {
    return '다른 직원이 먼저 상태를 변경했습니다. 주문을 다시 동기화합니다.'
  }
  if (error instanceof Error && error.message) return error.message
  return '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.'
}

function connectionCopy(state: StreamState): string {
  if (state.phase === 'open') return '실시간 연결됨'
  if (state.phase === 'offline') return '네트워크 오프라인'
  if (state.phase === 'reconnecting') {
    const seconds = state.retryInMs ? Math.max(1, Math.ceil(state.retryInMs / 1_000)) : null
    return seconds ? `${seconds}초 후 재연결` : '재연결 중'
  }
  if (state.phase === 'closed') return '연결 종료됨'
  return '연결 중'
}

export default function Dashboard({ config }: { config: DashboardConfig }) {
  const api = useMemo(
    () => createOrdersApi(config),
    [config.coreUrl, config.mode, config.storeId],
  )
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [connection, setConnection] = useState<StreamState>({ phase: 'connecting', attempt: 0 })
  const [activeLane, setActiveLane] = useState<LaneId>('pending')
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set())
  const [statusErrors, setStatusErrors] = useState<Record<string, string>>({})
  const [freshIds, setFreshIds] = useState<Set<string>>(new Set())
  const [latestNewOrder, setLatestNewOrder] = useState<Order | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [soundReady, setSoundReady] = useState(false)
  const [soundError, setSoundError] = useState<string | null>(null)
  const [statusNotice, setStatusNotice] = useState('')

  const streamRef = useRef<StreamHandle | null>(null)
  const seenIdsRef = useRef<Set<string>>(new Set())
  const hasHydratedRef = useRef(false)
  const freshTimersRef = useRef<Map<string, number>>(new Map())
  const alertTimerRef = useRef<number | null>(null)
  const noticeTimerRef = useRef<number | null>(null)
  const soundEnabledRef = useRef(soundEnabled)
  const soundReadyRef = useRef(soundReady)

  useEffect(() => {
    soundEnabledRef.current = soundEnabled
  }, [soundEnabled])

  useEffect(() => {
    soundReadyRef.current = soundReady
  }, [soundReady])

  useEffect(() => {
    const saved = window.localStorage.getItem('seatdrop-dashboard-sound')
    if (saved === 'off') setSoundEnabled(false)
  }, [])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    return () => {
      for (const timer of freshTimersRef.current.values()) window.clearTimeout(timer)
      if (alertTimerRef.current !== null) window.clearTimeout(alertTimerRef.current)
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current)
    }
  }, [])

  const announceStatus = useCallback((message: string) => {
    setStatusNotice(message)
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current)
    noticeTimerRef.current = window.setTimeout(() => setStatusNotice(''), 4_000)
  }, [])

  const clearOrderErrors = useCallback((orderIds: string[]) => {
    if (orderIds.length === 0) return
    setStatusErrors((current) => {
      const next = { ...current }
      let changed = false
      for (const orderId of orderIds) {
        if (orderId in next) {
          delete next[orderId]
          changed = true
        }
      }
      return changed ? next : current
    })
  }, [])

  const markNewOrder = useCallback((order: Order) => {
    const orderId = order.order_id
    const previousTimer = freshTimersRef.current.get(orderId)
    if (previousTimer) window.clearTimeout(previousTimer)

    setFreshIds((current) => new Set(current).add(orderId))
    setLatestNewOrder(order)

    freshTimersRef.current.set(
      orderId,
      window.setTimeout(() => {
        setFreshIds((current) => {
          const next = new Set(current)
          next.delete(orderId)
          return next
        })
        freshTimersRef.current.delete(orderId)
      }, 8_000),
    )

    if (alertTimerRef.current !== null) window.clearTimeout(alertTimerRef.current)
    alertTimerRef.current = window.setTimeout(() => setLatestNewOrder(null), 8_000)

    if (soundEnabledRef.current && soundReadyRef.current) {
      void playAlertSound().then((played) => {
        if (!played) {
          setSoundReady(false)
          setSoundError('브라우저에서 소리가 차단됐습니다. 소리 알림을 다시 시작해 주세요.')
        }
      })
    }
  }, [])

  useEffect(() => {
    const abortController = new AbortController()
    let disposed = false
    let handle: StreamHandle | null = null

    const applySnapshot = (snapshot: Order[]) => {
      if (disposed) return
      const unseenPending = hasHydratedRef.current
        ? snapshot.filter((order) => order.status === 'pending' && !seenIdsRef.current.has(order.order_id))
        : []
      for (const order of snapshot) seenIdsRef.current.add(order.order_id)
      setOrders((current) => mergeOrders(current, snapshot))
      clearOrderErrors(snapshot.map((order) => order.order_id))
      if (hasHydratedRef.current) unseenPending.forEach(markNewOrder)
      hasHydratedRef.current = true
    }

    const subscribe = () => {
      if (disposed) return
      handle = api.subscribe({
        onEvent: (event) => {
          if (disposed) return
          const isUnseenCreated =
            event.event === 'order.created' && !seenIdsRef.current.has(event.data.order_id)
          seenIdsRef.current.add(event.data.order_id)
          setOrders((current) => upsertOrder(current, event.data))
          clearOrderErrors([event.data.order_id])
          if (isUnseenCreated) markNewOrder(event.data)
        },
        onSnapshot: applySnapshot,
        onState: (state) => {
          if (disposed) return
          setConnection(state)
          if (state.phase === 'open') setLoadError(null)
        },
        onError: (error) => {
          if (!disposed) setLoadError(readableError(error))
        },
      })
      streamRef.current = handle
    }

    const bootstrap = async () => {
      setLoading(true)
      try {
        const initialOrders = await api.list(abortController.signal)
        if (disposed) return
        seenIdsRef.current = new Set(initialOrders.map((order) => order.order_id))
        hasHydratedRef.current = true
        setOrders(initialOrders)
        setLoadError(null)
      } catch (error) {
        if (!disposed && !(error instanceof DOMException && error.name === 'AbortError')) {
          setLoadError(readableError(error))
        }
      } finally {
        if (!disposed) {
          setLoading(false)
          subscribe()
        }
      }
    }

    void bootstrap()

    return () => {
      disposed = true
      abortController.abort()
      handle?.dispose()
      if (streamRef.current === handle) streamRef.current = null
    }
  }, [api, clearOrderErrors, markNewOrder])

  const refreshOrders = useCallback(async () => {
    setRefreshing(true)
    try {
      const snapshot = await api.list()
      for (const order of snapshot) seenIdsRef.current.add(order.order_id)
      setOrders((current) => mergeOrders(current, snapshot))
      clearOrderErrors(snapshot.map((order) => order.order_id))
      setLoadError(null)
      announceStatus('주문 목록을 최신 상태로 동기화했습니다.')
    } catch (error) {
      setLoadError(readableError(error))
    } finally {
      setRefreshing(false)
    }
  }, [announceStatus, api, clearOrderErrors])

  const handleStatusChange = useCallback(
    async (order: Order, nextStatus: OrderStatus) => {
      setBusyIds((current) => new Set(current).add(order.order_id))
      setStatusErrors((current) => {
        const next = { ...current }
        delete next[order.order_id]
        return next
      })

      try {
        const serverOrder = await api.patchStatus(order.order_id, nextStatus)
        const updated = serverOrder ?? {
          ...order,
          status: nextStatus,
          updated_at: new Date().toISOString(),
        }
        setOrders((current) => upsertOrder(current, updated))
        clearOrderErrors([order.order_id])
        announceStatus(`${seatAnnouncement(order)} 주문이 ${STATUS_NOTICE[nextStatus]} 상태로 바뀌었습니다.`)

        window.setTimeout(() => {
          const targetLane = laneForStatus(nextStatus)
          if (targetLane) {
            setActiveLane(targetLane)
            document.getElementById(orderCardId(order.order_id))?.focus()
          } else {
            document.getElementById('recent-order-history')?.focus()
          }
        }, 0)
      } catch (error) {
        const message = readableError(error)
        setStatusErrors((current) => ({ ...current, [order.order_id]: message }))
        if (error instanceof ApiError && error.status === 409) void refreshOrders()
      } finally {
        setBusyIds((current) => {
          const next = new Set(current)
          next.delete(order.order_id)
          return next
        })
      }
    },
    [announceStatus, api, clearOrderErrors, refreshOrders],
  )

  const handleArmSound = useCallback(async () => {
    setSoundError(null)
    const armed = await armAlertSound()
    setSoundReady(armed)
    soundReadyRef.current = armed
    if (!armed) setSoundError('소리를 시작하지 못했습니다. 브라우저의 소리 권한을 확인해 주세요.')
  }, [])

  const handleSoundToggle = useCallback(async () => {
    if (soundEnabled) {
      setSoundEnabled(false)
      soundEnabledRef.current = false
      window.localStorage.setItem('seatdrop-dashboard-sound', 'off')
      return
    }

    setSoundEnabled(true)
    soundEnabledRef.current = true
    window.localStorage.setItem('seatdrop-dashboard-sound', 'on')
    await handleArmSound()
  }, [handleArmSound, soundEnabled])

  const byLane = useMemo(() => {
    return LANES.reduce<Record<LaneId, Order[]>>(
      (result, lane) => {
        result[lane.id] = sortOldestFirst(orders.filter((order) => lane.statuses.includes(order.status)))
        return result
      },
      { pending: [], progress: [], ready: [] },
    )
  }, [orders])

  const history = useMemo(
    () =>
      orders
        .filter((order) => order.status === 'completed' || order.status === 'rejected')
        .sort((a, b) => timestamp(b.updated_at) - timestamp(a.updated_at)),
    [orders],
  )

  const visibleByLane = useMemo(
    () => ({
      pending: byLane.pending.slice(0, LANE_RENDER_LIMIT),
      progress: byLane.progress.slice(0, LANE_RENDER_LIMIT),
      ready: byLane.ready.slice(0, LANE_RENDER_LIMIT),
    }),
    [byLane],
  )
  const visibleHistory = history.slice(0, HISTORY_RENDER_LIMIT)

  const pendingCount = byLane.pending.length

  const selectLane = (laneId: LaneId) => {
    setActiveLane(laneId)
    window.requestAnimationFrame(() => {
      document.getElementById(`lane-section-${laneId}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
        inline: 'start',
      })
    })
  }

  const focusLatestOrder = () => {
    if (!latestNewOrder) return
    const currentOrder = orders.find((order) => order.order_id === latestNewOrder.order_id)
    if (!currentOrder) return
    const targetLane = laneForStatus(currentOrder.status)

    if (!targetLane) {
      setLatestNewOrder(null)
      document.getElementById('recent-order-history')?.focus()
      announceStatus('해당 주문은 이미 처리 내역으로 이동했습니다.')
      return
    }

    selectLane(targetLane)
    window.setTimeout(() => {
      const card = document.getElementById(orderCardId(currentOrder.order_id))
      card?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' })
      card?.focus({ preventScroll: true })
    }, 0)
  }

  const soundLabel = !soundEnabled ? '알림음 OFF' : soundReady ? '알림음 ON' : '알림음 대기'

  return (
    <div className={styles.dashboard} lang="ko">
      <a className={styles.skipLink} href="#order-board">주문 보드로 바로가기</a>

      <header className={styles.commandHeader}>
        <div className={styles.brandBlock}>
          <div className={styles.eyebrow}>
            <span className={styles.liveDot} aria-hidden="true" />
            SEATDROP · LIVE ORDER DESK
          </div>
          <h1>{config.storeId} 주문 보드</h1>
          <p>좌석 배달 주문을 접수하고 준비 상태를 한눈에 관리하세요.</p>
        </div>

        <div className={styles.headerControls}>
          <div className={`${styles.modeBadge} ${config.mode === 'mock' ? styles.mockMode : styles.realMode}`}>
            {config.mode === 'mock' ? 'MOCK · 9초 이벤트' : 'CORE LIVE'}
          </div>
          <div className={`${styles.pendingBadge} ${pendingCount > 0 ? styles.hasPending : ''}`}>
            <span>미접수</span>
            <strong>{pendingCount}</strong>
          </div>
          <button
            className={`${styles.connectionButton} ${styles[`connection_${connection.phase}`]}`}
            type="button"
            onClick={() => streamRef.current?.reconnect()}
            title="실시간 연결 다시 시도"
          >
            <span aria-hidden="true" />
            {connectionCopy(connection)}
          </button>
          <button
            className={`${styles.soundToggle} ${soundEnabled && soundReady ? styles.soundOn : ''}`}
            type="button"
            aria-pressed={soundEnabled}
            onClick={() => void handleSoundToggle()}
          >
            {soundLabel}
          </button>
        </div>
      </header>

      {soundEnabled && !soundReady ? (
        <section className={styles.soundGate} aria-label="소리 알림 설정">
          <div>
            <strong>새 주문 소리를 준비해 주세요</strong>
            <span>브라우저 정책상 처음 한 번은 직원의 탭이 필요합니다.</span>
          </div>
          <button type="button" onClick={() => void handleArmSound()}>소리 알림 시작</button>
        </section>
      ) : null}

      {soundError ? <p className={styles.soundError} role="alert">{soundError}</p> : null}

      {latestNewOrder ? (
        <section className={styles.newOrderAlert} role="alert" aria-live="assertive">
          <div>
            <span className={styles.alertKicker}>새 주문 도착</span>
            <strong>{seatAnnouncement(latestNewOrder)}</strong>
            <span>{latestNewOrder.items.length}개 메뉴 · 바로 확인해 주세요</span>
          </div>
          <button type="button" onClick={focusLatestOrder}>주문 카드 보기</button>
        </section>
      ) : null}

      {loadError ? (
        <section className={styles.errorBanner} role="alert">
          <span>{loadError}</span>
          <button type="button" disabled={refreshing} onClick={() => void refreshOrders()}>
            {refreshing ? '동기화 중…' : '다시 불러오기'}
          </button>
        </section>
      ) : null}

      <nav className={styles.laneTabs} aria-label="주문 상태 칸 선택">
        {LANES.map((lane) => (
          <button
            key={lane.id}
            type="button"
            className={activeLane === lane.id ? styles.activeTab : ''}
            aria-pressed={activeLane === lane.id}
            onClick={() => selectLane(lane.id)}
          >
            {lane.title}
            <span>{byLane[lane.id].length}</span>
          </button>
        ))}
      </nav>

      <main id="order-board" className={styles.board} aria-label="실시간 주문 칸반 보드">
        {LANES.map((lane) => (
          <section
            key={lane.id}
            id={`lane-section-${lane.id}`}
            className={`${styles.lane} ${styles[`lane_${lane.id}`]}`}
            data-mobile-active={activeLane === lane.id}
            aria-labelledby={`lane-${lane.id}`}
          >
            <header className={styles.laneHeader}>
              <div>
                <h2 id={`lane-${lane.id}`}>{lane.title}</h2>
                <p>{lane.description}</p>
              </div>
              <span>{byLane[lane.id].length}</span>
            </header>

            {loading ? (
              <div className={styles.loadingCards} aria-label="주문 불러오는 중">
                <div />
                <div />
              </div>
            ) : byLane[lane.id].length === 0 ? (
              <div className={styles.emptyLane}>
                <strong>현재 주문 없음</strong>
                <span>새 주문이 들어오면 이곳에 바로 표시됩니다.</span>
              </div>
            ) : (
              <ol className={styles.cardList}>
                {visibleByLane[lane.id].map((order) => (
                  <li key={order.order_id}>
                    <OrderCard
                      order={order}
                      now={now}
                      fresh={freshIds.has(order.order_id)}
                      busy={busyIds.has(order.order_id)}
                      errorMessage={statusErrors[order.order_id]}
                      onStatusChange={handleStatusChange}
                    />
                  </li>
                ))}
                {byLane[lane.id].length > LANE_RENDER_LIMIT ? (
                  <li className={styles.backlogNotice}>
                    다음 {byLane[lane.id].length - LANE_RENDER_LIMIT}건은 앞 주문을 처리하면 자동으로 표시됩니다.
                  </li>
                ) : null}
              </ol>
            )}
          </section>
        ))}
      </main>

      <details className={styles.history}>
        <summary id="recent-order-history">
          최근 처리 내역
          <span>{history.length}</span>
        </summary>
        {history.length === 0 ? (
          <p className={styles.emptyHistory}>완료되거나 거절된 주문이 아직 없습니다.</p>
        ) : (
          <ol className={styles.historyGrid}>
            {visibleHistory.map((order) => (
              <li key={order.order_id}>
                <OrderCard
                  order={order}
                  now={now}
                  fresh={false}
                  busy={false}
                  onStatusChange={handleStatusChange}
                />
              </li>
            ))}
          </ol>
        )}
      </details>

      <div className={styles.srOnly} aria-live="polite" aria-atomic="true">{statusNotice}</div>
    </div>
  )
}
