import { useEffect, useRef, useState } from 'react'
import type { Order, OrderStatus } from '@shared/types'
import styles from './dashboard.module.css'

const LOW_CONFIDENCE_THRESHOLD = 0.8

const STATUS_LABELS: Record<OrderStatus, string> = {
  pending: '미접수',
  accepted: '접수됨',
  preparing: '준비 중',
  ready: '준비 완료',
  completed: '전달 완료',
  rejected: '거절됨',
}

const NEXT_ACTION: Partial<Record<OrderStatus, { label: string; status: OrderStatus }>> = {
  pending: { label: '접수', status: 'accepted' },
  accepted: { label: '준비 시작', status: 'preparing' },
  preparing: { label: '준비 완료', status: 'ready' },
  ready: { label: '전달 완료', status: 'completed' },
}

const STATUS_CLASS: Record<OrderStatus, string> = {
  pending: styles.statusPending,
  accepted: styles.statusAccepted,
  preparing: styles.statusPreparing,
  ready: styles.statusReady,
  completed: styles.statusCompleted,
  rejected: styles.statusRejected,
}

interface OrderCardProps {
  order: Order
  now: number
  fresh: boolean
  busy: boolean
  errorMessage?: string
  onStatusChange: (order: Order, status: OrderStatus) => void
}

export function orderCardId(orderId: string): string {
  return `order-${orderId.replace(/[^a-zA-Z0-9_-]/g, '-')}`
}

function elapsed(createdAt: string, now: number) {
  const timestamp = Date.parse(createdAt)
  if (!Number.isFinite(timestamp)) {
    return { minutes: 0, label: '시간 미상', urgency: 'unknown' as const }
  }

  const minutes = Math.max(0, Math.floor((now - timestamp) / 60_000))
  if (minutes >= 10) return { minutes, label: `${minutes}분 경과 · 지연`, urgency: 'critical' as const }
  if (minutes >= 5) return { minutes, label: `${minutes}분 경과 · 주의`, urgency: 'warning' as const }
  if (minutes === 0) return { minutes, label: '방금 도착', urgency: 'normal' as const }
  return { minutes, label: `${minutes}분 경과`, urgency: 'normal' as const }
}

function seatLabel(order: Order): string {
  const { section, row, seat_no: seatNo } = order.seat
  const blockZone = !seatNo && (row === 'front' || row === 'middle' || row === 'rear')
  if (section && blockZone) {
    const zoneLabel = row === 'front' ? '앞쪽' : row === 'middle' ? '중간' : '뒤쪽'
    return `${section} 블록 · ${zoneLabel}`
  }
  if (section || row || seatNo) {
    return [
      section ? `${section}구역` : '구역 미상',
      row ? `${row}열` : '열 미상',
      seatNo ? `${seatNo}번` : '번호 미상',
    ].join(' · ')
  }
  return order.seat.raw || '좌석 정보 없음'
}

function maskPhone(phone: string): string {
  if (phone.length <= 4) return phone
  return `•••• ${phone.slice(-4)}`
}

export default function OrderCard({
  order,
  now,
  fresh,
  busy,
  errorMessage,
  onStatusChange,
}: OrderCardProps) {
  const [confirmReject, setConfirmReject] = useState(false)
  const rejectButtonRef = useRef<HTMLButtonElement>(null)
  const confirmButtonRef = useRef<HTMLButtonElement>(null)
  const age = elapsed(order.created_at, now)
  const confidence = Math.round(Math.max(0, Math.min(1, order.parse_confidence)) * 100)
  const blockDelivery =
    Boolean(order.seat.section) &&
    !order.seat.seat_no &&
    (order.seat.row === 'front' || order.seat.row === 'middle' || order.seat.row === 'rear')
  const missingSeat = blockDelivery
    ? false
    : !order.seat.section || !order.seat.row || !order.seat.seat_no
  const lowConfidence = order.parse_confidence < LOW_CONFIDENCE_THRESHOLD
  const needsReview = order.needs_clarification || lowConfidence || missingSeat
  const nextAction = NEXT_ACTION[order.status]

  useEffect(() => setConfirmReject(false), [order.status])

  useEffect(() => {
    if (confirmReject) confirmButtonRef.current?.focus()
  }, [confirmReject])

  const cancelReject = () => {
    setConfirmReject(false)
    window.setTimeout(() => rejectButtonRef.current?.focus(), 0)
  }

  const ageClass =
    age.urgency === 'critical'
      ? styles.ageCritical
      : age.urgency === 'warning'
        ? styles.ageWarning
        : styles.ageNormal

  return (
    <article
      id={orderCardId(order.order_id)}
      className={`${styles.orderCard} ${STATUS_CLASS[order.status]} ${fresh ? styles.freshOrder : ''}`}
      aria-busy={busy}
      tabIndex={-1}
    >
      <div className={styles.cardTopline}>
        <span className={`${styles.statusPill} ${STATUS_CLASS[order.status]}`}>{STATUS_LABELS[order.status]}</span>
        {fresh ? <span className={styles.newBadge}>NEW</span> : null}
        <time
          className={`${styles.age} ${ageClass}`}
          dateTime={order.created_at}
          aria-label={`${age.label}, ${new Date(order.created_at).toLocaleTimeString('ko-KR', {
            hour: 'numeric',
            minute: '2-digit',
          })} 주문`}
        >
          {age.label}
        </time>
      </div>

      <h3 className={styles.seat}>{seatLabel(order)}</h3>
      <p className={styles.seatRaw}>입력 위치: {order.seat.raw || '없음'}</p>

      {needsReview ? (
        <section className={styles.reviewWarning} aria-label="확인 필요한 주문">
          <div className={styles.reviewTitle}>
            <span aria-hidden="true">!</span>
            확인 필요 · 신뢰도 {confidence}%
          </div>
          <p>
            {order.clarification_reason ||
              (missingSeat ? '배송 위치 정보가 모두 확인되지 않았습니다.' : '주문 내용을 한 번 더 확인해 주세요.')}
          </p>
        </section>
      ) : null}

      <ul className={styles.itemList} aria-label="주문 메뉴">
        {order.items.map((item, index) => (
          <li key={`${item.name}-${index}`} className={styles.item}>
            <span className={styles.quantity}>{item.quantity}×</span>
            <span className={styles.itemCopy}>
              <strong>{item.name}</strong>
              {item.options ? <small>{item.options}</small> : null}
            </span>
          </li>
        ))}
      </ul>

      <div className={styles.orderMeta}>
        <span>#{order.order_id.slice(-6).toUpperCase()}</span>
        <span>{maskPhone(order.customer_phone)}</span>
      </div>

      {needsReview ? (
        <details className={styles.rawMessage}>
          <summary>원문 주문 보기</summary>
          <p>{order.raw_message}</p>
        </details>
      ) : null}

      {errorMessage ? <p className={styles.cardError} role="alert">{errorMessage}</p> : null}

      {nextAction ? (
        <div className={styles.actions}>
          <button
            className={styles.primaryAction}
            type="button"
            disabled={busy}
            onClick={() => onStatusChange(order, nextAction.status)}
          >
            {busy ? '변경 중…' : order.status === 'pending' && needsReview ? '확인 후 접수' : nextAction.label}
          </button>

          {order.status === 'pending' ? (
            confirmReject ? (
              <div className={styles.rejectConfirm}>
                <button type="button" disabled={busy} onClick={cancelReject}>
                  취소
                </button>
                <button
                  ref={confirmButtonRef}
                  className={styles.rejectDanger}
                  type="button"
                  disabled={busy}
                  onClick={() => onStatusChange(order, 'rejected')}
                >
                  거절 확인
                </button>
              </div>
            ) : (
              <button
                ref={rejectButtonRef}
                className={styles.rejectAction}
                type="button"
                disabled={busy}
                onClick={() => setConfirmReject(true)}
              >
                주문 거절
              </button>
            )
          ) : null}
        </div>
      ) : null}
    </article>
  )
}
