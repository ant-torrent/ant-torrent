import { Checkbox, Progress, Tag, theme } from 'antd'
import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  FolderOutlined,
  MoreOutlined,
} from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import type { Torrent } from '@/services/types'
import { STATUS_COLOR_OF } from '@/services/status'
import type { Feature } from '@/services/downloaders'
import { ETA_INFINITY, formatBytes, formatEta, formatRatio, formatSpeed } from '@/utils/format'
import { splitTags } from '@/utils/misc'

const ERROR_STATES = new Set(['error', 'missingFiles'])
const SEEDING_STATES = new Set(['uploading', 'forcedUP', 'stalledUP', 'queuedUP'])

interface Props {
  torrent: Torrent
  caps: ReadonlySet<Feature>
  selectMode: boolean
  selected: boolean
  onToggleSelect: (hash: string) => void
  onOpenDetail: (torrent: Torrent) => void
  onOpenActions: (torrent: Torrent) => void
}

/** 移动端单条种子卡片：名称 + 进度条 + 状态/体积/实时速度 + 分类标签/ETA/分享率 */
export default function TorrentMobileCard({
  torrent,
  caps,
  selectMode,
  selected,
  onToggleSelect,
  onOpenDetail,
  onOpenActions,
}: Props) {
  const { t } = useTranslation()
  const { token } = theme.useToken()

  const percent = Math.round(torrent.progress * 100)
  const isError = ERROR_STATES.has(torrent.state)
  const isSeeding = SEEDING_STATES.has(torrent.state)
  const tagList = splitTags(torrent.tags)
  const showCategory = caps.has('categories') && Boolean(torrent.category)
  const showEta = torrent.progress < 1 && torrent.eta > 0 && torrent.eta < ETA_INFINITY

  const progressStroke = isError
    ? token.colorError
    : isSeeding
      ? token.colorSuccess
      : torrent.progress >= 1
        ? token.colorSuccess
        : token.colorPrimary

  const handleCardActivate = () => {
    if (selectMode) {
      onToggleSelect(torrent.hash)
      return
    }
    if (caps.has('detail')) {
      onOpenDetail(torrent)
    } else {
      onOpenActions(torrent)
    }
  }

  return (
    <div
      className={`tm-card${selected ? ' tm-card-selected' : ''}`}
      role="button"
      tabIndex={0}
      aria-pressed={selectMode ? selected : undefined}
      onClick={handleCardActivate}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          handleCardActivate()
        }
      }}
    >
      {/* 顶行：多选框（选择模式） + 种子名称 + 更多操作按钮 */}
      <div className="tm-card-top">
        {selectMode && (
          <span
            className="tm-card-check"
            onClick={(e) => {
              e.stopPropagation()
              onToggleSelect(torrent.hash)
            }}
          >
            <Checkbox checked={selected} tabIndex={-1} aria-label={torrent.name} />
          </span>
        )}
        <div className="tm-card-title">{torrent.name}</div>
        <button
          type="button"
          className="tm-card-more"
          aria-label={t('torrents.col.actions')}
          onClick={(e) => {
            e.stopPropagation()
            onOpenActions(torrent)
          }}
        >
          <MoreOutlined style={{ fontSize: 18 }} />
        </button>
      </div>

      {/* 进度条 */}
      <Progress
        percent={percent}
        size="small"
        status={isError ? 'exception' : undefined}
        strokeColor={progressStroke}
        style={{ marginBottom: 0 }}
      />

      {/* 状态 + 大小 | 实时下载/上传速度 */}
      <div className="tm-card-metrics">
        <div className="tm-card-status-size">
          <Tag
            color={STATUS_COLOR_OF[torrent.state]}
            style={{ marginInlineEnd: 0, fontSize: 11, lineHeight: '18px' }}
          >
            {t(`status.${torrent.state}`)}
          </Tag>
          <span style={{ color: token.colorTextSecondary }}>{formatBytes(torrent.size)}</span>
        </div>

        <div className="tm-card-speeds">
          <span className={torrent.dlspeed > 0 ? 'tm-speed-dl-active' : undefined}>
            <ArrowDownOutlined style={{ fontSize: 11, marginRight: 2 }} aria-hidden="true" />
            {formatSpeed(torrent.dlspeed)}
          </span>
          <span className={torrent.upspeed > 0 ? 'tm-speed-up-active' : undefined}>
            <ArrowUpOutlined style={{ fontSize: 11, marginRight: 2 }} aria-hidden="true" />
            {formatSpeed(torrent.upspeed)}
          </span>
        </div>
      </div>

      {/* 底行：分类/标签 + ETA/分享率 */}
      <div className="tm-card-footer">
        {(showCategory || tagList.length > 0) && (
          <div className="tm-card-tags">
            {showCategory && (
              <Tag icon={<FolderOutlined />} color="processing">
                {torrent.category}
              </Tag>
            )}
            {tagList.slice(0, 2).map((tag) => (
              <Tag key={tag}>{tag}</Tag>
            ))}
            {tagList.length > 2 && <Tag>+{tagList.length - 2}</Tag>}
          </div>
        )}

        <div className="tm-card-meta-right">
          {showEta && <span>ETA {formatEta(torrent.eta)}</span>}
          <span>
            {t('torrents.col.ratio')} {formatRatio(torrent.ratio)}
          </span>
        </div>
      </div>
    </div>
  )
}
