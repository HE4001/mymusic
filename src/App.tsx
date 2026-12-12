import { RecordSleeve } from './components/Brand';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthGate } from './components/AuthGate';
import { Icon } from './components/Icon';
import { PlayerBar } from './components/PlayerBar';
import { QueuePanel } from './components/QueuePanel';
import { TrackList } from './components/TrackList';
import { usePlayer } from './hooks/usePlayer';
import { getLibrary } from './lib/api';
import type { Library, Track } from './types';
import './styles.css';

type LibraryState = 'loading' | 'ready' | 'error';
type Filter = 'all' | 'favorites';

interface LoadError {
  message: string;
}


function describeLibraryError(error: unknown): LoadError {
  return {
    message: error instanceof Error && error.message
      ? error.message
      : '暂时无法读取曲库，请检查网络后重试。',
  };
}

function FilterButtons({
  value,
  favoriteCount,
  onChange,
}: {
  value: Filter;
  favoriteCount: number;
  onChange: (filter: Filter) => void;
}) {
  return (
    <nav className="library-filters" aria-label="曲库筛选">
      <button
        type="button"
        className="filter-button"
        aria-pressed={value === 'all'}
        onClick={() => onChange('all')}
      >
        <Icon name="music" />
        <span>全部音乐</span>
      </button>
      <button
        type="button"
        className="filter-button"
        aria-pressed={value === 'favorites'}
        onClick={() => onChange('favorites')}
      >
        <Icon name="heart" />
        <span>我的收藏</span>
        {favoriteCount > 0 ? <span className="filter-count">{favoriteCount}</span> : null}
      </button>
    </nav>
  );
}

export default function App() {
  return <AuthGate><LibraryApp /></AuthGate>;
}

function LibraryApp() {
  const [library, setLibrary] = useState<Library | null>(null);
  const [libraryState, setLibraryState] = useState<LibraryState>('loading');
  const [loadError, setLoadError] = useState<LoadError | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [album, setAlbum] = useState('');
  const [queueOpen, setQueueOpen] = useState(false);

  useEffect(() => {
    const request = new AbortController();
    setLibrary(null);
    setLibraryState('loading');
    setLoadError(null);

    void getLibrary(request.signal)
      .then((nextLibrary) => {
        if (request.signal.aborted) return;
        setLibrary(nextLibrary);
        setLibraryState('ready');
      })
      .catch((error: unknown) => {
        if (request.signal.aborted) return;
        setLoadError(describeLibraryError(error));
        setLibraryState('error');
      });

    return () => request.abort();
  }, [reloadKey]);

  const tracks = library?.tracks ?? [];
  const player = usePlayer(tracks, {
    directPlayback: true,
    libraryLoaded: libraryState === 'ready',
  });
  const favoriteIds = useMemo(() => new Set(player.favorites), [player.favorites]);
  const albums = useMemo(() => [...new Set(tracks.map(track => track.album).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-CN')), [tracks]);
  const filteredTracks = useMemo(() => {
    const terms = query.trim().toLowerCase().split(/\s+/);
    return tracks.filter((track) => {
      if (album && track.album !== album) return false;
      if (filter === 'favorites' && !favoriteIds.has(track.id)) return false;
      const fields = [track.title, track.artist, track.album].join(' ').toLowerCase();
      return terms.every(term => fields.includes(term));
    });
  }, [album, favoriteIds, filter, query, tracks]);

  const playAll = useCallback(() => {
    if (!filteredTracks.length) return;
    player.setMode('sequence');
    player.startQueue(filteredTracks);
  }, [filteredTracks, player.setMode, player.startQueue]);

  const closeQueue = useCallback(() => setQueueOpen(false), []);
  const retryLibrary = useCallback(() => setReloadKey((value) => value + 1), []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.code !== 'Space') return;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;

      const target = event.target;
      if (target instanceof HTMLElement) {
        const isEditing =
          target.isContentEditable ||
          Boolean(target.closest('input, textarea, select, button, a, [contenteditable="true"]'));
        if (isEditing) return;
      }

      event.preventDefault();
      if (player.currentTrack) player.toggle();
      else playAll();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [player.toggle, player.currentTrack, playAll]);

  const selectTrack = useCallback(
    (track: Track, queue: Track[]) => {
      const isCurrent = player.currentTrack?.id === track.id;
      const isActive =
        player.status === 'playing' ||
        player.status === 'loading' ||
        player.status === 'buffering';

      if (isCurrent && isActive) {
        player.pause();
        return;
      }

      player.selectTrack(track, queue);
    },
    [player.currentTrack?.id, player.pause, player.selectTrack, player.status],
  );

  const noResults = tracks.length > 0 && filteredTracks.length === 0;
  const emptyFavorites = filter === 'favorites' && !favoriteIds.size;

  return (
    <div className="app-shell">
      <main className="library-panel" id="main-content">
        <div className="library-heading">
          <RecordSleeve />
          <div>
            <p className="eyebrow">PRIVATE COLLECTION</p>
            <h1>{filter === 'favorites' ? '我的收藏' : '我的音乐库'}</h1>
            <div className="collection-actions">
              <button className="primary" disabled={!filteredTracks.length} onClick={playAll}>
                <Icon name="play" filled />播放全部
              </button>
              {libraryState === 'ready' && <span aria-live="polite">{filteredTracks.length} 首歌曲</span>}
            </div>
          </div>
        </div>

        <div className="library-toolbar">
          <FilterButtons value={filter} favoriteCount={favoriteIds.size} onChange={setFilter} />
          <label className="search">
            <Icon name="search" />
            <input type="search" placeholder="搜索歌曲、歌手、专辑" aria-label="搜索歌曲、歌手、专辑"
              value={query} onChange={event => setQuery(event.target.value)} />
          </label>
          {albums.length > 0 && <select className="album-filter" aria-label="筛选专辑" value={album} onChange={event => setAlbum(event.target.value)}>
            <option value="">全部专辑</option>
            {albums.map(name => <option key={name} value={name}>{name}</option>)}
          </select>}
        </div>

        {libraryState === 'loading' ? (
          <div className="state-panel" role="status" aria-live="polite">
            <span className="loading-indicator" aria-hidden="true" />
            <h3>正在加载曲库</h3>
            <p>正在读取歌曲列表。</p>
          </div>
        ) : null}

        {libraryState === 'error' && loadError ? (
          <div className="state-panel state-panel-error" role="alert">
            <span className="state-icon" aria-hidden="true">!</span>
            <h3>曲库加载失败</h3>
            <p>{loadError.message}</p>
            <div className="state-actions">
              <button type="button" className="secondary-action" onClick={retryLibrary}>重试</button>
            </div>
          </div>
        ) : null}

        {libraryState === 'ready' && tracks.length === 0 ? (
          <div className="state-panel" role="status">
            <span className="state-icon"><Icon name="queue" /></span>
            <h3>曲库还没有歌曲</h3>
            <p>添加歌曲后，即可在这里浏览和播放。</p>
          </div>
        ) : null}

        {libraryState === 'ready' && noResults ? (
          <div className="state-panel" role="status">
            <span className="state-icon"><Icon name="search" /></span>
            <h3>{emptyFavorites ? '还没有收藏歌曲' : '没有找到匹配歌曲'}</h3>
            {emptyFavorites ? <p>在歌曲列表中点按爱心即可收藏。</p> :
              <button className="secondary-action" onClick={() => { setQuery(''); setAlbum(''); }}>清除筛选</button>}
          </div>
        ) : null}

        {libraryState === 'ready' && filteredTracks.length > 0 ? (
          <TrackList
            key={JSON.stringify([filter, album, query])}
            tracks={filteredTracks}
            currentTrackId={player.currentTrack?.id ?? null}
            playbackStatus={player.status}
            favorites={favoriteIds}
            onSelect={selectTrack}
            onToggleFavorite={player.toggleFavorite}
          />
        ) : null}
      </main>

      <PlayerBar controller={player} onStart={playAll} canStart={filteredTracks.length > 0} onOpenQueue={() => setQueueOpen(true)} />
      <QueuePanel
        open={queueOpen}
        queue={player.queue}
        tracks={tracks}
        currentTrackId={player.currentTrack?.id ?? null}
        playbackStatus={player.status}
        favorites={favoriteIds}
        onClose={closeQueue}
        onPlay={player.playQueued}
        onToggleFavorite={player.toggleFavorite}
      />
    </div>
  );
}
