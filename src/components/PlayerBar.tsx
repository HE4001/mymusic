import { Icon } from './Icon';
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { PlaybackMode, PlaybackStatus, PlayerController, Track } from '../types';
import { formatTime } from './TrackList';

interface PlayerBarProps {
  controller: PlayerController;
  onStart: () => void;
  preview?: Track;
  onOpenQueue: () => void;
}

const MODE_ORDER: PlaybackMode[] = ['sequence', 'shuffle', 'repeat-one'];
const MODE_LABEL: Record<PlaybackMode, string> = {
  sequence: '顺序播放',
  shuffle: '随机播放',
  'repeat-one': '单曲循环',
};
function statusText(status: PlaybackStatus): string {
  switch (status) {
    case 'loading': return '正在载入';
    case 'playing': return '正在播放';
    case 'paused': return '已暂停';
    case 'buffering': return '正在缓冲';
    case 'error': return '播放出错';
    default: return '选择一首歌曲开始播放';
  }
}

function nextMode(mode: PlaybackMode): PlaybackMode {
  const index = MODE_ORDER.indexOf(mode);
  return MODE_ORDER[(index + 1) % MODE_ORDER.length];
}

export function PlayerBar({ controller, onOpenQueue, onStart, preview }: PlayerBarProps) {
  const {
    currentTrack,
    status,
    currentTime,
    duration,
    volume,
    mode,
    canSeek,
    error,
    notice,
    toggle,
    pause,
    next,
    previous,
    seek,
    setVolume,
    setMode,
    toggleFavorite,
    retry,
    favorites,
  } = controller;
  const [seekPreview, setSeekPreview] = useState<number | null>(null);
  const seekPreviewRef = useRef<number | null>(null);
  const seekInteractionRef = useRef<{
    pointerId: number;
    input: HTMLInputElement;
    changed: boolean;
  } | null>(null);
  const [expanded, setExpanded] = useState(false);
  const expandedDialog = useRef<HTMLDialogElement>(null);

  const cancelSeek = useCallback(() => {
    const interaction = seekInteractionRef.current;
    seekInteractionRef.current = null;
    seekPreviewRef.current = null;
    setSeekPreview(null);
    if (interaction?.input.hasPointerCapture?.(interaction.pointerId)) {
      interaction.input.releasePointerCapture?.(interaction.pointerId);
    }
  }, []);

  useEffect(() => {
    cancelSeek();
    return cancelSeek;
  }, [cancelSeek, currentTrack?.id]);

  useEffect(() => {
    const dialog = expandedDialog.current;
    if (!dialog) return;
    if (expanded && !dialog.open) dialog.showModal();
    if (!expanded && dialog.open) dialog.close();
  }, [expanded]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 841px)');
    const resize = () => {
      cancelSeek();
      if (desktop.matches) setExpanded(false);
    };
    desktop.addEventListener('change', resize);
    return () => desktop.removeEventListener('change', resize);
  }, [cancelSeek]);

  const shownTrack = currentTrack ?? preview;
  const hasTrack = currentTrack !== null;
  const isPlaying = status === 'playing';
  const isBusy = status === 'loading' || status === 'buffering';
  const shouldPause = isPlaying || isBusy;
  const shownTime = seekPreview ?? currentTime;
  const safeDuration = duration !== null && Number.isFinite(duration) && duration > 0 ? duration : null;
  const shownDuration = safeDuration ?? shownTrack?.duration ?? null;
  const rangeMax = shownDuration ?? 1;
  const rangeValue = Math.min(Math.max(shownTime, 0), rangeMax);
  const isFavorite = shownTrack ? favorites.includes(shownTrack.id) : false;
  const mobileMessage = error || notice;

  useEffect(() => {
    if (!canSeek || safeDuration === null) cancelSeek();
  }, [canSeek, cancelSeek, safeDuration]);

  const previewSeek = (seconds: number, input: HTMLInputElement) => {
    const interaction = seekInteractionRef.current;
    if (interaction && interaction.input !== input) return;
    seekPreviewRef.current = seconds;
    if (interaction) interaction.changed = true;
    setSeekPreview(seconds);
  };

  const commitSeek = () => {
    const interaction = seekInteractionRef.current;
    if (interaction && !interaction.changed) {
      cancelSeek();
      return;
    }
    const seconds = seekPreviewRef.current;
    if (seconds === null) {
      cancelSeek();
      return;
    }
    cancelSeek();
    if (canSeek) seek(seconds);
  };

  const beginPointerSeek = (event: ReactPointerEvent<HTMLInputElement>, initialValue: number) => {
    if (event.button !== 0 || !event.isPrimary || seekInteractionRef.current) return;
    seekInteractionRef.current = {
      pointerId: event.pointerId,
      input: event.currentTarget,
      changed: false,
    };
    // Keep the thumb on the current position until the native range emits its first change.
    seekPreviewRef.current = initialValue;
    setSeekPreview(initialValue);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const commitPointerSeek = (event: ReactPointerEvent<HTMLInputElement>) => {
    const interaction = seekInteractionRef.current;
    if (interaction && interaction.pointerId !== event.pointerId) return;
    commitSeek();
  };

  const cancelPointerSeek = (event: ReactPointerEvent<HTMLInputElement>) => {
    const interaction = seekInteractionRef.current;
    if (!interaction || interaction.pointerId === event.pointerId) cancelSeek();
  };

  const openQueueFromExpanded = () => {
    setExpanded(false);
    onOpenQueue();
  };

  const renderProgress = (inputId: string) => (
    <div className="progress-control">
      <span className="time-readout">{formatTime(shownTime)}</span>
      <label className="visually-hidden" htmlFor={inputId}>播放进度</label>
      <input
        id={inputId}
        className="progress-range"
        type="range"
        min="0"
        max={rangeMax}
        step="0.1"
        value={rangeValue}
        style={{ '--filled': `${rangeValue / rangeMax * 100}%` } as React.CSSProperties}
        disabled={!canSeek || safeDuration === null}
        aria-valuetext={`${formatTime(shownTime)} / ${formatTime(shownDuration)}`}
        onPointerDown={(event) => beginPointerSeek(event, rangeValue)}
        onChange={(event) => previewSeek(Number(event.target.value), event.currentTarget)}
        onPointerUp={commitPointerSeek}
        onPointerCancel={cancelPointerSeek}
        onLostPointerCapture={cancelPointerSeek}
        onKeyUp={commitSeek}
        onBlur={commitSeek}
      />
      <span className="time-readout">{formatTime(shownDuration)}</span>
    </div>
  );

  const transport = (compact = false) => (
    <div className={`transport-controls${compact ? ' compact' : ''}`}>
      {!compact ? (
        <button type="button" className="icon-button" aria-label="上一首" disabled={!hasTrack} onClick={previous}>
          <Icon name="previous" />
        </button>
      ) : null}
      <button
        type="button"
        className="primary-play-button"
        data-active={shouldPause || undefined}
        aria-label={shouldPause ? '暂停' : '播放'}
        disabled={!hasTrack && !preview}
        onClick={!hasTrack ? onStart : shouldPause ? pause : toggle}
      >
        <Icon name={shouldPause ? 'pause' : 'play'} filled={!shouldPause} />
      </button>
      <button type="button" className="icon-button" aria-label="下一首" disabled={!hasTrack} onClick={next}>
        <Icon name="next" />
      </button>
    </div>
  );

  const renderCurrentTrackInfo = () => {
    const secondaryText =
      mobileMessage
        ? mobileMessage
        : currentTrack
          ? currentTrack.artist || '未知歌手'
          : preview ? '待播放' : statusText(status);

    return (
      <>
        <span className="now-art" aria-hidden="true" />
        <span className="now-copy">
          <strong title={shownTrack?.title}>{shownTrack?.title || '暂无歌曲'}</strong>
          <span
            className={mobileMessage ? (error ? 'is-error' : 'is-notice') : undefined}
            title={secondaryText}
          >
            {secondaryText}
          </span>
        </span>
      </>
    );
  };

  const fullPlayer = (mobile: boolean) => (
    <div className="expanded-player-card" data-playing={isPlaying || undefined}>
      <div className="dialog-heading">
        <span role="status">
          <span className="equalizer" aria-hidden="true"><i /><i /><i /><i /><i /></span>
          {hasTrack ? statusText(status) : '待播放'}
        </span>
        {mobile && <button type="button" className="icon-button" aria-label="关闭完整播放器"
          onClick={() => setExpanded(false)}><Icon name="close" /></button>}
      </div>
      <img className="expanded-art" src="/cover.svg" alt="" />
      <div className="expanded-track-copy">
        <h2 id={mobile ? "expanded-player-title" : "desktop-player-title"}>{shownTrack?.title || '暂无歌曲'}</h2>
        <p>{shownTrack ? shownTrack.artist || '未知歌手' : ''}{shownTrack?.album ? ` · ${shownTrack.album}` : ''}</p>
      </div>
      <div className="expanded-progress">{renderProgress(mobile ? 'expanded-player-progress' : 'desktop-player-progress')}</div>
      {transport()}
      <div className="expanded-tools">
        <button
          type="button"
          className="tool-button"
          aria-label={`当前为${MODE_LABEL[mode]}，点击切换`}
          onClick={() => setMode(nextMode(mode))}
        >
          <Icon name={mode === 'repeat-one' ? 'repeat' : mode} />
          <span>{MODE_LABEL[mode]}</span>
        </button>
        <button
          type="button"
          className="tool-button"
          aria-label={isFavorite ? '取消收藏当前歌曲' : '收藏当前歌曲'}
          aria-pressed={isFavorite}
          disabled={!shownTrack}
          onClick={() => shownTrack && toggleFavorite(shownTrack.id)}
        >
          <Icon name="heart" filled={isFavorite} />
          <span>{isFavorite ? '已收藏' : '收藏'}</span>
        </button>
        <button type="button" className="tool-button" aria-label="打开播放队列" onClick={mobile ? openQueueFromExpanded : onOpenQueue}>
          <Icon name="queue" />
          <span>队列</span>
        </button>
      </div>
      {!mobile && <label className="volume-control">
        <Icon name="volume" />
        <input type="range" aria-label="音量" min="0" max="1" step="0.01" value={volume}
          style={{ '--filled': `${volume * 100}%` } as React.CSSProperties}
          aria-valuetext={`${Math.round(volume * 100)}%`}
          onChange={event => setVolume(Number(event.target.value))} />
      </label>}
      {error ? (
        <div className="expanded-message player-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={retry}>重试</button>
        </div>
      ) : notice ? <p className="expanded-message" role="status">{notice}</p> : null}
    </div>
  );

  return (
    <>
      <aside className="desktop-player" aria-label="播放器">{fullPlayer(false)}</aside>
      <footer className="player-bar" aria-label="迷你播放器">
        <div className="mobile-mini-player">
          <div
            className="mini-progress"
            aria-hidden="true"
            style={{ '--player-progress': `${safeDuration ? Math.min(currentTime / safeDuration, 1) * 100 : 0}%` } as React.CSSProperties}
          />
          <button
            type="button"
            className="mobile-now-button"
            aria-label={shownTrack ? `打开完整播放器${mobileMessage ? `：${mobileMessage}` : ''}` : '还没有播放歌曲'}
            disabled={!shownTrack}
            onClick={() => setExpanded(true)}
          >
            {renderCurrentTrackInfo()}
          </button>
          {transport(true)}
          <button className="icon-button" aria-label="打开播放队列" onClick={onOpenQueue}><Icon name="queue" /></button>
        </div>
      </footer>

      <dialog
        ref={expandedDialog}
        className="expanded-player-dialog"
        aria-labelledby="expanded-player-title"
        onCancel={() => setExpanded(false)}
        onClose={() => setExpanded(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) setExpanded(false);
        }}
      >
        {expanded && fullPlayer(true)}
      </dialog>
    </>
  );
}
