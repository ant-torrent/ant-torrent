import { useEffect, useMemo, useState } from 'react'
import type { Dispatch, Key, SetStateAction } from 'react'
import { Alert, Badge, Button, Checkbox, Empty, Input, Pagination, Select, Space, Tabs, Tag, theme } from 'antd'
import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  CheckSquareOutlined,
  DeleteOutlined,
  EllipsisOutlined,
  FilterOutlined,
  PauseOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
  SettingOutlined,
  SortAscendingOutlined,
  SortDescendingOutlined,
} from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import i18next from 'i18next'
import type { ServerConfig } from '@/services/api/client'
import type { ServerState, Torrent } from '@/services/types'
import type { Feature } from '@/services/downloaders'
import { torrentFilterI18nKey, type TorrentFilterKey } from '@/services/status'
import { UNCATEGORIZED, UNTAGGED, type TorrentFilters } from '@/hooks/useTorrentFilters'
import { formatSpeed } from '@/utils/format'
import TorrentMobileCard from './TorrentMobileCard'
import TorrentFilterDrawer from './TorrentFilterDrawer'
import TorrentMobileActionSheet from './TorrentMobileActionSheet'
import './TorrentsMobile.css'

const PAGE_SIZE = 20

/** 快捷状态胶囊（与筛选抽屉中的 statuses 同步） */
const QUICK_STATUS_KEYS: TorrentFilterKey[] = [
  'all',
  'downloading',
  'seeding',
  'completed',
  'stopped',
  'active',
  'errored',
]

type SortField = 'added_on' | 'name' | 'progress' | 'dlspeed' | 'upspeed' | 'size' | 'ratio' | 'eta'
type SortOrder = 'asc' | 'desc'

const nameCompare = (a: string, b: string): number =>
  a.localeCompare(b, i18next.language, { numeric: true, sensitivity: 'base' })

interface Props {
  servers: ServerConfig[]
  activeServer: ServerConfig | undefined
  activeServerId: string | null
  onSelectServer: (id: string) => void
  serverError?: string
  serverState?: ServerState
  onRetryServer: () => void
  onOpenSettings: () => void
  totalCount: number
  filteredTorrents: Torrent[]
  filters: TorrentFilters
  setFilters: Dispatch<SetStateAction<TorrentFilters>>
  categories: string[]
  tags: string[]
  trackerDomains: string[]
  caps: ReadonlySet<Feature>
  selectedRowKeys: Key[]
  setSelectedRowKeys: Dispatch<SetStateAction<Key[]>>
  onBatchAction: (action: 'pause' | 'resume' | 'recheck' | 'delete') => Promise<void>
  onOpenAdd: () => void
  onOpenDetail: (torrent: Torrent) => void
  onRefreshTaxonomy: () => void
}

/** 种子列表页移动端视图（< 768px）：卡片列表 + 快捷状态筛选 + 底部筛选/操作抽屉 + 固定批量栏 */
export default function TorrentsMobileView({
  servers,
  activeServer,
  activeServerId,
  onSelectServer,
  serverError,
  serverState,
  onRetryServer,
  onOpenSettings,
  totalCount,
  filteredTorrents,
  filters,
  setFilters,
  categories,
  tags,
  trackerDomains,
  caps,
  selectedRowKeys,
  setSelectedRowKeys,
  onBatchAction,
  onOpenAdd,
  onOpenDetail,
  onRefreshTaxonomy,
}: Props) {
  const { t } = useTranslation()
  const { token } = theme.useToken()

  const [sortField, setSortField] = useState<SortField>('added_on')
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc')
  const [selectMode, setSelectMode] = useState(false)
  const [filterOpen, setFilterOpen] = useState(false)
  const [sheetTargets, setSheetTargets] = useState<Torrent[]>([])
  // 按筛选/排序签名为页码分桶：条件变化自动回到第 1 页，无需 effect 级联渲染
  const paginationScope = `${sortField}:${sortOrder}:${filters.search}:${filters.tracker}:${filters.statuses.join(',')}:${filters.categories.join(',')}:${filters.tags.join(',')}`
  const [pageState, setPageState] = useState<{ scope: string; page: number }>({
    scope: paginationScope,
    page: 1,
  })
  const page = pageState.scope === paginationScope ? pageState.page : 1

  // 批量栏打开时给根滚动容器补 scroll-padding-bottom（WCAG 2.4.11）
  useEffect(() => {
    document.documentElement.classList.toggle('tm-batch-scroll-pad', selectMode)
    return () => {
      document.documentElement.classList.remove('tm-batch-scroll-pad')
    }
  }, [selectMode])

  const sortedTorrents = useMemo(() => {
    const list = [...filteredTorrents]
    const dir = sortOrder === 'asc' ? 1 : -1
    list.sort((a, b) => {
      let cmp = 0
      switch (sortField) {
        case 'name':
          cmp = nameCompare(a.name, b.name)
          break
        case 'progress':
          cmp = a.progress - b.progress
          break
        case 'dlspeed':
          cmp = a.dlspeed - b.dlspeed
          break
        case 'upspeed':
          cmp = a.upspeed - b.upspeed
          break
        case 'size':
          cmp = a.size - b.size
          break
        case 'ratio':
          cmp = a.ratio - b.ratio
          break
        case 'eta':
          cmp = a.eta - b.eta
          break
        case 'added_on':
        default:
          cmp = a.added_on - b.added_on
          break
      }
      return cmp * dir
    })
    return list
  }, [filteredTorrents, sortField, sortOrder])

  const totalPages = Math.max(1, Math.ceil(sortedTorrents.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedTorrents = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE
    return sortedTorrents.slice(start, start + PAGE_SIZE)
  }, [sortedTorrents, safePage])

  const selectedSet = useMemo(() => new Set(selectedRowKeys as string[]), [selectedRowKeys])
  const selectedTorrents = useMemo(
    () => sortedTorrents.filter((item) => selectedSet.has(item.hash)),
    [sortedTorrents, selectedSet],
  )

  const allFilteredSelected =
    sortedTorrents.length > 0 && sortedTorrents.every((item) => selectedSet.has(item.hash))
  const someFilteredSelected =
    !allFilteredSelected && sortedTorrents.some((item) => selectedSet.has(item.hash))

  const activeFilterCount =
    filters.statuses.length +
    (caps.has('categories') ? filters.categories.length : 0) +
    filters.tags.length +
    (filters.tracker ? 1 : 0)

  const toggleSelect = (hash: string) => {
    setSelectedRowKeys((keys) =>
      keys.includes(hash) ? keys.filter((k) => k !== hash) : [...keys, hash],
    )
  }

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedRowKeys([])
    } else {
      setSelectedRowKeys(sortedTorrents.map((item) => item.hash))
    }
  }

  const exitSelectMode = () => {
    setSelectMode(false)
    setSelectedRowKeys([])
  }

  const handleQuickStatus = (key: TorrentFilterKey) => {
    if (key === 'all') {
      setFilters((f) => ({ ...f, statuses: [] }))
      return
    }
    setFilters((f) => {
      const isOnlyThis = f.statuses.length === 1 && f.statuses[0] === key
      return { ...f, statuses: isOnlyThis ? [] : [key] }
    })
  }

  const isQuickStatusActive = (key: TorrentFilterKey) => {
    if (key === 'all') return filters.statuses.length === 0
    return filters.statuses.includes(key)
  }

  const sortOptions: { label: string; value: SortField }[] = [
    { label: t('torrents.col.addedOn'), value: 'added_on' },
    { label: t('torrents.col.name'), value: 'name' },
    { label: t('torrents.col.progress'), value: 'progress' },
    { label: t('torrents.col.dlspeed'), value: 'dlspeed' },
    { label: t('torrents.col.upspeed'), value: 'upspeed' },
    { label: t('torrents.col.size'), value: 'size' },
    { label: t('torrents.col.ratio'), value: 'ratio' },
    { label: t('torrents.col.eta'), value: 'eta' },
  ]

  const hasSecondaryFilterTags =
    (caps.has('categories') && filters.categories.length > 0) ||
    filters.tags.length > 0 ||
    Boolean(filters.tracker)

  return (
    <div className={`tm-root${selectMode ? ' tm-has-batch-bar' : ''}`}>
      {/* 当前服务器连接异常提示 */}
      {serverError && (
        <Alert
          type="error"
          showIcon
          title={`${activeServer?.name ?? activeServerId ?? ''} · ${t('torrents.serverError')}`}
          description={
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span style={{ overflowWrap: 'anywhere' }}>{serverError}</span>
              <Space wrap>
                <Button size="small" onClick={onRetryServer}>
                  {t('common.retry')}
                </Button>
                <Button size="small" icon={<SettingOutlined />} onClick={onOpenSettings}>
                  {t('torrents.goSettings')}
                </Button>
              </Space>
            </div>
          }
        />
      )}

      {/* 顶栏卡片：服务器切换 + 实时速度与数量摘要 + 搜索与操作 */}
      <div className="tm-header-panel">
        {servers.length > 1 && (
          <Tabs
            className="tm-server-tabs"
            size="small"
            activeKey={activeServerId ?? undefined}
            onChange={onSelectServer}
            items={servers.map((s) => ({ key: s.id, label: s.name }))}
          />
        )}

        <div className="tm-summary-bar" style={{ paddingTop: servers.length > 1 ? 0 : 6 }}>
          <div className="tm-summary-speeds">
            <span style={{ color: (serverState?.dl_info_speed ?? 0) > 0 ? token.colorPrimary : undefined }}>
              <ArrowDownOutlined style={{ fontSize: 11, marginRight: 2 }} aria-hidden="true" />
              {formatSpeed(serverState?.dl_info_speed ?? 0)}
            </span>
            <span style={{ color: (serverState?.up_info_speed ?? 0) > 0 ? token.colorSuccess : undefined }}>
              <ArrowUpOutlined style={{ fontSize: 11, marginRight: 2 }} aria-hidden="true" />
              {formatSpeed(serverState?.up_info_speed ?? 0)}
            </span>
          </div>
          <span>
            {filteredTorrents.length === totalCount
              ? t('torrents.mobile.countTotal', { count: totalCount })
              : t('torrents.mobile.countFiltered', {
                  shown: filteredTorrents.length,
                  total: totalCount,
                })}
          </span>
        </div>

        {/* 搜索框 + 筛选抽屉按钮 + 添加种子按钮 */}
        <div className="tm-search-row">
          <Input
            placeholder={t('torrents.searchPlaceholder')}
            prefix={<SearchOutlined />}
            value={filters.search}
            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
            allowClear
          />
          <Badge count={activeFilterCount} size="small" offset={[-4, 4]}>
            <Button
              className="tm-icon-btn"
              icon={<FilterOutlined />}
              type={activeFilterCount > 0 ? 'primary' : 'default'}
              ghost={activeFilterCount > 0}
              aria-label={t('torrents.mobile.filter')}
              onClick={() => setFilterOpen(true)}
            />
          </Badge>
          <Button
            className="tm-icon-btn"
            type="primary"
            icon={<PlusOutlined />}
            aria-label={t('torrents.addTorrent')}
            onClick={onOpenAdd}
          />
        </div>

        {/* 快捷状态胶囊 */}
        <div className="tm-chips-scroll" role="group" aria-label={t('torrents.filterStatus')}>
          {QUICK_STATUS_KEYS.map((key) => {
            const active = isQuickStatusActive(key)
            return (
              <button
                key={key}
                type="button"
                className={`tm-chip${active ? ' tm-chip-active' : ''}`}
                aria-pressed={active}
                onClick={() => handleQuickStatus(key)}
              >
                {t(torrentFilterI18nKey(key))}
              </button>
            )
          })}
        </div>

        {/* 排序 + 批量选择开关 */}
        <div className="tm-controls-row">
          <div className="tm-sort-group">
            <Select
              size="small"
              value={sortField}
              onChange={(val) => setSortField(val)}
              options={sortOptions}
              style={{ minWidth: 116 }}
              aria-label={t('torrents.mobile.sortBy')}
            />
            <Button
              size="small"
              icon={sortOrder === 'asc' ? <SortAscendingOutlined /> : <SortDescendingOutlined />}
              aria-label={sortOrder === 'asc' ? t('torrents.mobile.sortAsc') : t('torrents.mobile.sortDesc')}
              onClick={() => setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'))}
            />
          </div>

          <Button
            size="small"
            type={selectMode ? 'primary' : 'default'}
            ghost={selectMode}
            icon={<CheckSquareOutlined />}
            onClick={() => {
              if (selectMode) exitSelectMode()
              else setSelectMode(true)
            }}
          >
            {selectMode ? t('torrents.mobile.cancelSelect') : t('torrents.mobile.select')}
          </Button>
        </div>

        {/* 分类 / 标签 / Tracker 已选筛选标签回显 */}
        {hasSecondaryFilterTags && (
          <div className="tm-active-filters">
            {caps.has('categories') &&
              filters.categories.map((cat) => (
                <Tag
                  key={`cat:${cat}`}
                  closable
                  onClose={() =>
                    setFilters((f) => ({ ...f, categories: f.categories.filter((c) => c !== cat) }))
                  }
                >
                  {t('torrents.filterCategory')}: {cat === UNCATEGORIZED ? t('torrents.uncategorized') : cat}
                </Tag>
              ))}
            {filters.tags.map((tag) => (
              <Tag
                key={`tag:${tag}`}
                closable
                onClose={() => setFilters((f) => ({ ...f, tags: f.tags.filter((x) => x !== tag) }))}
              >
                {t('torrents.filterTag')}: {tag === UNTAGGED ? t('torrents.untagged') : tag}
              </Tag>
            ))}
            {filters.tracker && (
              <Tag
                closable
                onClose={() => setFilters((f) => ({ ...f, tracker: '' }))}
              >
                {t('torrents.filterTracker')}: {filters.tracker}
              </Tag>
            )}
          </div>
        )}
      </div>

      {/* 种子卡片列表 */}
      {pagedTorrents.length === 0 ? (
        <div
          style={{
            background: token.colorBgContainer,
            border: `1px solid ${token.colorBorderSecondary}`,
            borderRadius: token.borderRadiusLG,
            padding: '32px 16px',
          }}
        >
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('common.empty')} />
        </div>
      ) : (
        <div className="tm-card-list">
          {pagedTorrents.map((torrent) => (
            <TorrentMobileCard
              key={torrent.hash}
              torrent={torrent}
              caps={caps}
              selectMode={selectMode}
              selected={selectedSet.has(torrent.hash)}
              onToggleSelect={toggleSelect}
              onOpenDetail={onOpenDetail}
              onOpenActions={(item) => setSheetTargets([item])}
            />
          ))}
        </div>
      )}

      {/* 分页 */}
      {sortedTorrents.length > PAGE_SIZE && (
        <div className="tm-pagination">
          <Pagination
            simple
            current={safePage}
            pageSize={PAGE_SIZE}
            total={sortedTorrents.length}
            onChange={(nextPage) => {
              setPageState({ scope: paginationScope, page: nextPage })
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
          />
        </div>
      )}

      {/* 底部固定批量操作栏 */}
      {selectMode && (
        <div className="tm-batch-bar" role="region" aria-label={t('torrents.mobile.batchBar')}>
          <div className="tm-batch-bar-top">
            <Checkbox
              checked={allFilteredSelected}
              indeterminate={someFilteredSelected}
              onChange={toggleSelectAll}
            >
              {t('torrents.selectAll')}
            </Checkbox>
            <Space size={8}>
              <Tag color="blue" style={{ marginInlineEnd: 0 }}>
                {t('torrents.selected', { count: selectedRowKeys.length })}
              </Tag>
              <Button size="small" type="link" onClick={exitSelectMode} style={{ padding: '0 4px' }}>
                {t('torrents.mobile.done')}
              </Button>
            </Space>
          </div>

          <div className="tm-batch-bar-actions">
            <button
              type="button"
              className="tm-batch-btn"
              disabled={selectedRowKeys.length === 0}
              onClick={() => void onBatchAction('resume')}
            >
              <PlayCircleOutlined style={{ fontSize: 16 }} aria-hidden="true" />
              <span>{t('torrents.batchResume')}</span>
            </button>
            <button
              type="button"
              className="tm-batch-btn"
              disabled={selectedRowKeys.length === 0}
              onClick={() => void onBatchAction('pause')}
            >
              <PauseOutlined style={{ fontSize: 16 }} aria-hidden="true" />
              <span>{t('torrents.batchPause')}</span>
            </button>
            <button
              type="button"
              className="tm-batch-btn"
              disabled={selectedRowKeys.length === 0}
              onClick={() => void onBatchAction('recheck')}
            >
              <ReloadOutlined style={{ fontSize: 16 }} aria-hidden="true" />
              <span>{t('torrents.batchRecheck')}</span>
            </button>
            <button
              type="button"
              className="tm-batch-btn"
              disabled={selectedTorrents.length === 0}
              onClick={() => setSheetTargets(selectedTorrents)}
            >
              <EllipsisOutlined style={{ fontSize: 16 }} aria-hidden="true" />
              <span>{t('torrents.mobile.more')}</span>
            </button>
            <button
              type="button"
              className="tm-batch-btn tm-batch-btn-danger"
              disabled={selectedRowKeys.length === 0}
              onClick={() => void onBatchAction('delete')}
            >
              <DeleteOutlined style={{ fontSize: 16 }} aria-hidden="true" />
              <span>{t('torrents.batchDelete')}</span>
            </button>
          </div>
        </div>
      )}

      {/* 底部多维筛选抽屉 */}
      <TorrentFilterDrawer
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        filters={filters}
        setFilters={setFilters}
        categories={categories}
        tags={tags}
        trackerDomains={trackerDomains}
        caps={caps}
      />

      {/* 底部操作面板（单条或批量） */}
      {activeServer && (
        <TorrentMobileActionSheet
          targets={sheetTargets}
          categories={caps.has('categories') ? categories : []}
          tags={tags}
          server={activeServer}
          onViewDetail={onOpenDetail}
          onClearSelection={() => {
            setSelectedRowKeys([])
            setSelectMode(false)
          }}
          onClose={() => setSheetTargets([])}
          onRefreshTaxonomy={onRefreshTaxonomy}
        />
      )}
    </div>
  )
}
