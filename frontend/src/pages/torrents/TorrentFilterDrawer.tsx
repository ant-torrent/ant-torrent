import { Button, Drawer, Select, Space, Typography } from 'antd'
import { useTranslation } from 'react-i18next'
import type { Dispatch, SetStateAction } from 'react'
import { TORRENT_FILTER_KEYS, torrentFilterI18nKey, type TorrentFilterKey } from '@/services/status'
import type { Feature } from '@/services/downloaders'
import { UNCATEGORIZED, UNTAGGED, type TorrentFilters } from '@/hooks/useTorrentFilters'

const { Text } = Typography

interface Props {
  open: boolean
  onClose: () => void
  filters: TorrentFilters
  setFilters: Dispatch<SetStateAction<TorrentFilters>>
  categories: string[]
  tags: string[]
  trackerDomains: string[]
  caps: ReadonlySet<Feature>
}

/** 移动端筛选底部抽屉：集中承载状态 / 分类 / 标签 / Tracker 多维筛选 */
export default function TorrentFilterDrawer({
  open,
  onClose,
  filters,
  setFilters,
  categories,
  tags,
  trackerDomains,
  caps,
}: Props) {
  const { t } = useTranslation()

  const hasFilters =
    filters.statuses.length > 0 ||
    filters.categories.length > 0 ||
    filters.tags.length > 0 ||
    Boolean(filters.tracker)

  const handleReset = () => {
    setFilters((f) => ({
      ...f,
      statuses: [],
      categories: [],
      tags: [],
      tracker: '',
    }))
  }

  return (
    <Drawer
      title={t('torrents.mobile.filterTitle')}
      placement="bottom"
      open={open}
      onClose={onClose}
      size="auto"
      styles={{
        wrapper: { maxHeight: '82dvh', borderRadius: '14px 14px 0 0', overflow: 'hidden' },
        body: { padding: '16px 16px 20px' },
        footer: {
          paddingBottom: 'max(12px, env(safe-area-inset-bottom, 0px))',
        },
      }}
      footer={
        <div style={{ display: 'flex', gap: 12 }}>
          <Button block disabled={!hasFilters} onClick={handleReset}>
            {t('common.reset')}
          </Button>
          <Button block type="primary" onClick={onClose}>
            {t('torrents.mobile.done')}
          </Button>
        </div>
      }
    >
      <Space orientation="vertical" size={16} style={{ width: '100%' }}>
        {/* 状态筛选 */}
        <div>
          <Text type="secondary" style={{ display: 'block', marginBottom: 6, fontSize: 13 }}>
            {t('torrents.filterStatus')}
          </Text>
          <Select
            mode="multiple"
            placeholder={t('torrents.filterStatus')}
            value={filters.statuses}
            onChange={(vals) => setFilters((f) => ({ ...f, statuses: (vals ?? []) as TorrentFilterKey[] }))}
            style={{ width: '100%' }}
            maxTagCount="responsive"
            allowClear
            options={TORRENT_FILTER_KEYS.map((key) => ({
              label: t(torrentFilterI18nKey(key)),
              value: key,
            }))}
          />
        </div>

        {/* 分类筛选（tr 无分类概念，按能力隐藏） */}
        {caps.has('categories') && (
          <div>
            <Text type="secondary" style={{ display: 'block', marginBottom: 6, fontSize: 13 }}>
              {t('torrents.filterCategory')}
            </Text>
            <Select
              mode="multiple"
              placeholder={t('torrents.filterCategory')}
              value={filters.categories}
              onChange={(vals) => setFilters((f) => ({ ...f, categories: vals ?? [] }))}
              style={{ width: '100%' }}
              maxTagCount="responsive"
              allowClear
              options={[
                { label: t('torrents.uncategorized'), value: UNCATEGORIZED },
                ...categories.map((c) => ({ label: c, value: c })),
              ]}
            />
          </div>
        )}

        {/* 标签筛选 */}
        <div>
          <Text type="secondary" style={{ display: 'block', marginBottom: 6, fontSize: 13 }}>
            {t('torrents.filterTag')}
          </Text>
          <Select
            mode="multiple"
            placeholder={t('torrents.filterTag')}
            value={filters.tags}
            onChange={(vals) => setFilters((f) => ({ ...f, tags: vals ?? [] }))}
            style={{ width: '100%' }}
            maxTagCount="responsive"
            allowClear
            options={[
              { label: t('torrents.untagged'), value: UNTAGGED },
              ...tags.map((tag) => ({ label: tag, value: tag })),
            ]}
          />
        </div>

        {/* Tracker 域名筛选 */}
        <div>
          <Text type="secondary" style={{ display: 'block', marginBottom: 6, fontSize: 13 }}>
            {t('torrents.filterTracker')}
          </Text>
          <Select
            placeholder={t('torrents.filterTracker')}
            value={filters.tracker || undefined}
            onChange={(val) => setFilters((f) => ({ ...f, tracker: val ?? '' }))}
            style={{ width: '100%' }}
            allowClear
            showSearch
            options={trackerDomains.map((d) => ({ label: d, value: d }))}
          />
        </div>
      </Space>
    </Drawer>
  )
}
