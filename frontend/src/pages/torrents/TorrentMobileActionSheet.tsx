import { useCallback, useMemo, useRef, useState } from 'react'
import { App, Button, Checkbox, Divider, Drawer, Input, InputNumber, Modal, Radio, Typography, theme } from 'antd'
import {
  AppstoreOutlined,
  ArrowLeftOutlined,
  ArrowUpOutlined,
  CheckOutlined,
  ClearOutlined,
  CloseCircleOutlined,
  DashboardOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EyeOutlined,
  FlagOutlined,
  FolderOpenOutlined,
  PauseOutlined,
  PieChartOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  ReloadOutlined,
  RightOutlined,
  StopOutlined,
  SyncOutlined,
  TagOutlined,
  ThunderboltOutlined,
  UploadOutlined,
  VerticalAlignMiddleOutlined,
  VerticalAlignTopOutlined,
} from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import { torrentsApi, type ServerConfig } from '@/services/api/client'
import { torrentOps } from '@/services/api/torrentOps'
import { supports } from '@/services/downloaders'
import { refreshServer } from '@/hooks/useTorrentPolling'
import { splitTags } from '@/utils/misc'
import { DirPathInput } from '@/components/DirPathInput'
import type { Torrent } from '@/services/types'

const { Text } = Typography

const PAUSED_STATES = new Set(['pausedUP', 'pausedDL'])
const ERRORED_STATES = new Set(['error', 'missingFiles'])

type LimitMode = 'global' | 'none' | 'custom'
type SheetView = 'root' | 'category' | 'tags' | 'limits' | 'priority'
type ModalKind = 'dlLimit' | 'upLimit' | 'shareLimits' | 'location' | 'newCategory' | 'newTag' | null

interface Props {
  /** 操作目标列表（非空时打开底部操作面板；单条或批量均支持） */
  targets: Torrent[]
  categories: string[]
  tags: string[]
  server: ServerConfig
  onViewDetail: (torrent: Torrent) => void
  onClearSelection: () => void
  onClose: () => void
  onRefreshTaxonomy: () => void
}

/**
 * 移动端种子操作底部抽屉（替代桌面端右键菜单，支持单种子与批量操作）。
 * 子菜单改为抽屉内二级视图切换，避免触屏设备上悬浮子菜单误触与遮挡。
 */
export default function TorrentMobileActionSheet({
  targets,
  categories,
  tags,
  server,
  onViewDetail,
  onClearSelection,
  onClose,
  onRefreshTaxonomy,
}: Props) {
  const { t } = useTranslation()
  const { message, modal } = App.useApp()
  const { token } = theme.useToken()

  const [view, setView] = useState<SheetView>('root')
  const [modalKind, setModalKind] = useState<ModalKind>(null)
  // 打开参数弹窗时把当前目标集转存进状态，关闭抽屉后弹窗提交仍可读取
  const [modalTargets, setModalTargets] = useState<Torrent[]>([])
  const [submitting, setSubmitting] = useState(false)

  const [speedVal, setSpeedVal] = useState<number | null>(null)
  const [textVal, setTextVal] = useState('')
  const [ratioMode, setRatioMode] = useState<LimitMode>('global')
  const [ratioVal, setRatioVal] = useState<number | null>(null)
  const [seedMode, setSeedMode] = useState<LimitMode>('global')
  const [seedVal, setSeedVal] = useState<number | null>(null)
  const deleteFilesRef = useRef(false)

  const curTargets = targets.length > 0 ? targets : modalTargets

  const hashes = useMemo(() => curTargets.map((item) => item.hash), [curTargets])
  const single = curTargets.length === 1 ? curTargets[0]! : null
  const anchor = curTargets[0] ?? null

  const ops = useMemo(() => torrentOps(server), [server])
  const can = useCallback((f: Parameters<typeof supports>[1]) => supports(server, f), [server])

  const canResume = curTargets.some((item) => PAUSED_STATES.has(item.state) || item.state === 'error')
  const canPause = curTargets.some((item) => !PAUSED_STATES.has(item.state) && !ERRORED_STATES.has(item.state))
  const allForced = curTargets.length > 0 && curTargets.every((item) => item.force_start)
  const hasIncomplete = curTargets.some((item) => item.progress < 1)
  const allAutoTmm = curTargets.length > 0 && curTargets.every((item) => item.auto_tmm)
  const anchorTags = useMemo(() => new Set(splitTags(anchor?.tags ?? '')), [anchor?.tags])

  const run = useCallback(
    async (action: () => Promise<unknown>, okMsg?: string) => {
      setSubmitting(true)
      try {
        await action()
        message.success(okMsg ?? t('torrents.ctx.done', { count: hashes.length }))
        void refreshServer(server.id)
        return true
      } catch (err) {
        message.error(err instanceof Error ? err.message : String(err))
        return false
      } finally {
        setSubmitting(false)
      }
    },
    [hashes.length, message, server.id, t],
  )

  const handleSheetClose = () => {
    setView('root')
    onClose()
  }

  const openModal = (kind: Exclude<ModalKind, null>) => {
    setModalTargets(curTargets)
    const kb = (v: number) => (v > 0 ? Math.round(v / 1024) : null)
    if (kind === 'dlLimit') setSpeedVal(single ? kb(single.dl_limit) : null)
    if (kind === 'upLimit') setSpeedVal(single ? kb(single.up_limit) : null)
    if (kind === 'shareLimits') {
      const mode = (v: number): LimitMode => (v === -2 || v === 0 ? 'global' : v === -1 ? 'none' : 'custom')
      setRatioMode(single ? mode(single.ratio_limit) : 'global')
      setRatioVal(single && single.ratio_limit > 0 ? single.ratio_limit : null)
      setSeedMode(single ? mode(single.seeding_time_limit) : 'global')
      setSeedVal(single && single.seeding_time_limit > 0 ? single.seeding_time_limit : null)
    }
    setTextVal(kind === 'location' ? (single?.save_path ?? '') : '')
    setModalKind(kind)
    handleSheetClose()
  }

  const closeModal = () => {
    setModalKind(null)
    setModalTargets([])
  }

  const runAndClose = async (action: () => Promise<unknown>, okMsg?: string) => {
    const ok = await run(action, okMsg)
    if (ok) handleSheetClose()
  }

  const handleDelete = () => {
    const targetHashes = hashes
    handleSheetClose()
    deleteFilesRef.current = false
    modal.confirm({
      title: t('torrents.confirmDelete', { count: targetHashes.length }),
      icon: <DeleteOutlined style={{ color: token.colorError }} />,
      content: (
        <div style={{ marginTop: 8 }}>
          <Checkbox defaultChecked={false} onChange={(e) => (deleteFilesRef.current = e.target.checked)}>
            {t('torrents.deleteFiles')}
          </Checkbox>
        </div>
      ),
      okButtonProps: { danger: true },
      onOk: async () => {
        const ok = await run(
          () => ops.remove(targetHashes, deleteFilesRef.current),
          t('torrents.ctx.done', { count: targetHashes.length }),
        )
        if (ok) onClearSelection()
      },
    })
  }

  const submitModal = async () => {
    if (!modalKind) return
    let ok = false
    if (modalKind === 'dlLimit' || modalKind === 'upLimit') {
      const bytes = (speedVal ?? 0) * 1024
      ok = await run(() =>
        modalKind === 'dlLimit'
          ? ops.setSpeedLimits(hashes, { dl: bytes })
          : ops.setSpeedLimits(hashes, { up: bytes }),
      )
    } else if (modalKind === 'shareLimits') {
      const resolve = (m: LimitMode, val: number | null): number | undefined =>
        m === 'global' ? -2 : m === 'none' ? -1 : (val ?? undefined)
      const ratioLimit = resolve(ratioMode, ratioVal)
      const seedingTimeLimit = resolve(seedMode, seedVal)
      if (
        (ratioMode === 'custom' && ratioLimit === undefined) ||
        (seedMode === 'custom' && seedingTimeLimit === undefined)
      ) {
        message.warning(t('torrents.ctx.fillCustom'))
        return
      }
      ok = await run(() => torrentsApi.setShareLimits(server.id, hashes, { ratioLimit, seedingTimeLimit }))
    } else if (modalKind === 'location') {
      if (!textVal.trim()) {
        message.warning(t('torrents.ctx.pathRequired'))
        return
      }
      ok = await run(() => torrentsApi.setLocation(server.id, hashes, textVal.trim()))
    } else if (modalKind === 'newCategory') {
      const name = textVal.trim()
      if (!name) {
        message.warning(t('torrents.ctx.nameRequired'))
        return
      }
      ok = await run(() => torrentsApi.setCategory(server.id, hashes, name))
      if (ok) onRefreshTaxonomy()
    } else if (modalKind === 'newTag') {
      const list = textVal
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
      if (list.length === 0) {
        message.warning(t('torrents.ctx.nameRequired'))
        return
      }
      ok = await run(() => ops.setTags(hashes, list, 'add'))
      if (ok) onRefreshTaxonomy()
    }
    if (ok) closeModal()
  }

  const modalTitles: Record<string, string> = {
    dlLimit: t('torrents.ctx.dlLimit'),
    upLimit: t('torrents.ctx.upLimit'),
    shareLimits: t('torrents.ctx.shareLimits'),
    location: t('torrents.ctx.savePath'),
    newCategory: t('torrents.ctx.newCategory'),
    newTag: t('torrents.ctx.newTag'),
  }

  const subViewTitles: Record<Exclude<SheetView, 'root'>, string> = {
    category: t('torrents.ctx.category'),
    tags: t('torrents.ctx.tag'),
    limits: t('torrents.ctx.speedLimit'),
    priority: t('torrents.ctx.filePriority'),
  }

  const drawerTitle =
    view === 'root' ? (
      <div style={{ minWidth: 0 }}>
        <div className="tm-sheet-title">
          {single ? single.name : t('torrents.ctx.applyTo', { count: curTargets.length })}
        </div>
      </div>
    ) : (
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Button
          type="text"
          size="small"
          icon={<ArrowLeftOutlined />}
          aria-label={t('torrents.mobile.back')}
          onClick={() => setView('root')}
        />
        <span>{subViewTitles[view]}</span>
      </div>
    )

  return (
    <>
      <Drawer
        title={drawerTitle}
        placement="bottom"
        open={targets.length > 0 && modalKind === null}
        onClose={handleSheetClose}
        size="auto"
        styles={{
          wrapper: { maxHeight: '82dvh', borderRadius: '14px 14px 0 0', overflow: 'hidden' },
          header: { padding: '12px 16px' },
          body: { padding: '8px 0 max(12px, env(safe-area-inset-bottom, 0px))' },
        }}
      >
        {view === 'root' && (
          <div>
            {/* 高频快捷操作区（大触控热区） */}
            <div className="tm-quick-grid">
              {single && can('detail') && (
                <button
                  type="button"
                  className="tm-quick-btn"
                  onClick={() => {
                    onClose()
                    onViewDetail(single)
                  }}
                >
                  <EyeOutlined />
                  <span>{t('torrents.ctx.detail')}</span>
                </button>
              )}
              <button
                type="button"
                className="tm-quick-btn"
                disabled={!canResume || submitting}
                onClick={() => void runAndClose(() => ops.start(hashes), `${t('torrents.batchResume')} ${hashes.length}`)}
              >
                <PlayCircleOutlined />
                <span>{t('torrents.ctx.resume')}</span>
              </button>
              <button
                type="button"
                className="tm-quick-btn"
                disabled={!canPause || submitting}
                onClick={() => void runAndClose(() => ops.stop(hashes), `${t('torrents.batchPause')} ${hashes.length}`)}
              >
                <PauseOutlined />
                <span>{t('torrents.ctx.pause')}</span>
              </button>
              <button
                type="button"
                className="tm-quick-btn"
                disabled={submitting}
                onClick={() =>
                  void runAndClose(() => ops.recheck(hashes), `${t('torrents.batchRecheck')} ${hashes.length}`)
                }
              >
                <ReloadOutlined />
                <span>{t('torrents.batchRecheck')}</span>
              </button>
            </div>

            <Divider style={{ margin: '8px 0' }} />

            {/* 完整管理动作列表 */}
            <div className="tm-sheet-list">
              <SheetRow
                icon={<ThunderboltOutlined />}
                label={
                  can('forceStartToggle')
                    ? allForced
                      ? t('torrents.ctx.unforce')
                      : t('torrents.ctx.force')
                    : t('torrents.ctx.forceNow')
                }
                disabled={submitting}
                onClick={() => void runAndClose(() => ops.forceStart(hashes, !allForced))}
              />

              {can('categories') && (
                <SheetRow
                  icon={<AppstoreOutlined />}
                  label={t('torrents.ctx.category')}
                  extra={single?.category || undefined}
                  arrow
                  onClick={() => setView('category')}
                />
              )}

              <SheetRow
                icon={<TagOutlined />}
                label={t('torrents.ctx.tag')}
                extra={single && anchorTags.size > 0 ? String(anchorTags.size) : undefined}
                arrow
                onClick={() => setView('tags')}
              />

              <SheetRow
                icon={<DashboardOutlined />}
                label={t('torrents.ctx.speedLimit')}
                arrow
                onClick={() => setView('limits')}
              />

              {can('location') && (
                <SheetRow
                  icon={<FolderOpenOutlined />}
                  label={t('torrents.ctx.savePath')}
                  onClick={() => openModal('location')}
                />
              )}

              {can('filePriority') && (
                <SheetRow
                  icon={<FlagOutlined />}
                  label={t('torrents.ctx.filePriority')}
                  disabled={!hasIncomplete}
                  arrow
                  onClick={() => setView('priority')}
                />
              )}

              {can('autoTMM') && (
                <SheetRow
                  icon={<SyncOutlined />}
                  label={t('torrents.ctx.autoTmm')}
                  checked={allAutoTmm}
                  disabled={submitting}
                  onClick={() => void runAndClose(() => torrentsApi.setAutoManagement(server.id, hashes, !allAutoTmm))}
                />
              )}

              <Divider style={{ margin: '6px 0' }} />

              <SheetRow
                icon={<DeleteOutlined />}
                label={t('torrents.ctx.delete')}
                danger
                onClick={handleDelete}
              />
            </div>
          </div>
        )}

        {view === 'category' && (
          <div className="tm-sheet-list">
            <SheetRow
              icon={<PlusOutlined />}
              label={t('torrents.ctx.newCategory')}
              onClick={() => openModal('newCategory')}
            />
            {categories.length > 0 && <Divider style={{ margin: '6px 0' }} />}
            {categories.map((c) => (
              <SheetRow
                key={c}
                label={c}
                checked={single?.category === c}
                disabled={submitting}
                onClick={() => void runAndClose(() => torrentsApi.setCategory(server.id, hashes, c))}
              />
            ))}
            <Divider style={{ margin: '6px 0' }} />
            <SheetRow
              icon={<ClearOutlined />}
              label={t('torrents.ctx.clearCategory')}
              disabled={submitting}
              onClick={() => void runAndClose(() => torrentsApi.setCategory(server.id, hashes, ''))}
            />
          </div>
        )}

        {view === 'tags' && (
          <div className="tm-sheet-list">
            <SheetRow
              icon={<PlusOutlined />}
              label={t('torrents.ctx.newTag')}
              onClick={() => openModal('newTag')}
            />
            {tags.length > 0 && <Divider style={{ margin: '6px 0' }} />}
            {tags.map((tag) => (
              <SheetRow
                key={tag}
                label={tag}
                checked={anchorTags.has(tag)}
                disabled={submitting}
                onClick={() =>
                  void runAndClose(() =>
                    anchorTags.has(tag)
                      ? ops.setTags(hashes, [tag], 'remove')
                      : ops.setTags(hashes, [tag], 'add'),
                  )
                }
              />
            ))}
            <Divider style={{ margin: '6px 0' }} />
            <SheetRow
              icon={<CloseCircleOutlined />}
              label={t('torrents.ctx.clearTags')}
              disabled={anchorTags.size === 0 || submitting}
              onClick={() => void runAndClose(() => ops.setTags(hashes, [], 'remove'))}
            />
          </div>
        )}

        {view === 'limits' && (
          <div className="tm-sheet-list">
            <SheetRow
              icon={<DownloadOutlined />}
              label={t('torrents.ctx.dlLimit')}
              onClick={() => openModal('dlLimit')}
            />
            <SheetRow
              icon={<UploadOutlined />}
              label={t('torrents.ctx.upLimit')}
              onClick={() => openModal('upLimit')}
            />
            {can('shareLimits') && (
              <>
                <Divider style={{ margin: '6px 0' }} />
                <SheetRow
                  icon={<PieChartOutlined />}
                  label={t('torrents.ctx.shareLimits')}
                  onClick={() => openModal('shareLimits')}
                />
              </>
            )}
          </div>
        )}

        {view === 'priority' && (
          <div className="tm-sheet-list">
            <SheetRow
              icon={<VerticalAlignTopOutlined />}
              label={t('torrents.ctx.prioMax')}
              disabled={submitting}
              onClick={() => void runAndClose(() => torrentsApi.setAllFilesPriority(server.id, hashes, 7))}
            />
            <SheetRow
              icon={<ArrowUpOutlined />}
              label={t('torrents.ctx.prioHigh')}
              disabled={submitting}
              onClick={() => void runAndClose(() => torrentsApi.setAllFilesPriority(server.id, hashes, 6))}
            />
            <SheetRow
              icon={<VerticalAlignMiddleOutlined />}
              label={t('torrents.ctx.prioNormal')}
              disabled={submitting}
              onClick={() => void runAndClose(() => torrentsApi.setAllFilesPriority(server.id, hashes, 1))}
            />
            <Divider style={{ margin: '6px 0' }} />
            <SheetRow
              icon={<StopOutlined />}
              label={t('torrents.ctx.prioSkip')}
              disabled={submitting}
              onClick={() => void runAndClose(() => torrentsApi.setAllFilesPriority(server.id, hashes, 0))}
            />
          </div>
        )}
      </Drawer>

      {/* 参数输入弹窗（限速 / 分享率 / 保存路径 / 新建分类与标签） */}
      <Modal
        open={modalKind !== null}
        title={modalKind ? modalTitles[modalKind] : ''}
        okText={t('common.save')}
        cancelText={t('common.cancel')}
        confirmLoading={submitting}
        onOk={() => void submitModal()}
        onCancel={closeModal}
        destroyOnHidden
        width="calc(100vw - 24px)"
        style={{ maxWidth: 460 }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Text type="secondary" ellipsis>
            {t('torrents.ctx.applyTo', { count: hashes.length })}
            {single ? ` · ${single.name}` : null}
          </Text>

          {(modalKind === 'dlLimit' || modalKind === 'upLimit') && (
            <>
              <InputNumber
                autoFocus
                min={0}
                value={speedVal}
                onChange={(v) => setSpeedVal(v)}
                suffix="KiB/s"
                style={{ width: '100%' }}
                placeholder="0"
              />
              <Text type="secondary" style={{ fontSize: 12 }}>
                {t('torrents.ctx.unlimitedHint')}
              </Text>
            </>
          )}

          {modalKind === 'shareLimits' && (
            <>
              <MobileLimitField
                label={t('torrents.ctx.ratioField')}
                mode={ratioMode}
                onMode={setRatioMode}
                value={ratioVal}
                onValue={setRatioVal}
                min={0}
                step={0.1}
              />
              <MobileLimitField
                label={t('torrents.ctx.seedingField')}
                mode={seedMode}
                onMode={setSeedMode}
                value={seedVal}
                onValue={setSeedVal}
                min={1}
                step={30}
                suffix={t('torrents.unitMinute')}
              />
            </>
          )}

          {modalKind === 'location' && (
            <DirPathInput
              serverId={server.id}
              value={textVal}
              onChange={setTextVal}
              placeholder="/downloads/anime"
            />
          )}

          {modalKind === 'newCategory' && (
            <Input
              autoFocus
              value={textVal}
              onChange={(e) => setTextVal(e.target.value)}
              placeholder={t('torrents.ctx.categoryNamePh')}
              onPressEnter={() => void submitModal()}
            />
          )}

          {modalKind === 'newTag' && (
            <Input
              autoFocus
              value={textVal}
              onChange={(e) => setTextVal(e.target.value)}
              placeholder={t('torrents.ctx.tagNamePh')}
              onPressEnter={() => void submitModal()}
            />
          )}
        </div>
      </Modal>
    </>
  )
}

function SheetRow({
  icon,
  label,
  extra,
  checked,
  arrow,
  danger,
  disabled,
  onClick,
}: {
  icon?: React.ReactNode
  label: string
  extra?: string
  checked?: boolean
  arrow?: boolean
  danger?: boolean
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className={`tm-sheet-row${danger ? ' tm-sheet-row-danger' : ''}`}
      disabled={disabled}
      onClick={onClick}
    >
      {icon && <span className="tm-sheet-row-icon" aria-hidden="true">{icon}</span>}
      <span className="tm-sheet-row-label">{label}</span>
      {extra && <span className="tm-sheet-row-extra">{extra}</span>}
      {checked && <CheckOutlined className="tm-sheet-row-check" aria-hidden="true" />}
      {arrow && <RightOutlined className="tm-sheet-row-arrow" aria-hidden="true" />}
    </button>
  )
}

function MobileLimitField({
  label,
  mode,
  onMode,
  value,
  onValue,
  min,
  step,
  suffix,
}: {
  label: string
  mode: LimitMode
  onMode: (m: LimitMode) => void
  value: number | null
  onValue: (v: number | null) => void
  min: number
  step: number
  suffix?: string
}) {
  const { t } = useTranslation()
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <Text strong style={{ fontSize: 13 }}>{label}</Text>
      <Radio.Group
        value={mode}
        onChange={(e) => onMode(e.target.value as LimitMode)}
        options={[
          { label: t('torrents.ctx.followGlobal'), value: 'global' },
          { label: t('torrents.ctx.noLimit'), value: 'none' },
          { label: t('torrents.ctx.custom'), value: 'custom' },
        ]}
      />
      {mode === 'custom' && (
        <InputNumber
          min={min}
          step={step}
          value={value}
          onChange={onValue}
          suffix={suffix}
          style={{ width: '100%' }}
        />
      )}
    </div>
  )
}
