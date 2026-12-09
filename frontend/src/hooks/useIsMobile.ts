import { useSyncExternalStore } from 'react'

/** 与 Ant Design md 断点（768px）对齐的移动端视口判定 */
const MOBILE_QUERY = '(max-width: 767px)'

const subscribe = (onChange: () => void) => {
  const mq = window.matchMedia(MOBILE_QUERY)
  mq.addEventListener('change', onChange)
  return () => mq.removeEventListener('change', onChange)
}

const getSnapshot = () => window.matchMedia(MOBILE_QUERY).matches
const getServerSnapshot = () => false

/** 响应式移动端判定（基于 useSyncExternalStore，首帧同步读取且无闪烁） */
export function useIsMobile(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
