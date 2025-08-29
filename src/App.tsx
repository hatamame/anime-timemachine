import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';

// --- 型定義 ---
// APIから返されるデータ構造に合わせて型を拡張・詳細化
interface Name {
  full: string;
  native: string;
}

interface Image {
  large: string;
}

interface Title {
  romaji: string;
  english: string | null;
  native: string;
}

interface CoverImage extends Image {
  color: string | null;
}

interface Studio {
  id: number;
  name: string;
  isAnimationStudio: boolean;
}

interface VoiceActor {
  id: number;
  name: Name;
  image: Image;
}

interface Character {
  id: number;
  name: Name;
  image: Image;
}

interface CharacterEdge {
  role: 'MAIN' | 'SUPPORTING' | 'BACKGROUND';
  node: Character;
  voiceActors: VoiceActor[];
}

interface FuzzyDate {
  year: number | null;
  month: number | null;
  day: number | null;
}

interface Trailer {
  id: string;
  site: string;
  thumbnail: string;
}

interface ExternalLink {
  id: number;
  url: string;
  site: string;
}

interface Anime {
  id: number;
  title: Title;
  coverImage: CoverImage;
  genres: string[];
  averageScore: number | null;
  siteUrl: string;
  startDate: FuzzyDate;
  endDate: FuzzyDate;
  trailer: Trailer | null;
  externalLinks: ExternalLink[] | null;
  studios: {
    nodes: Studio[];
  };
  characters: {
    edges: CharacterEdge[];
  };
}

interface PageInfo {
  total: number;
  currentPage: number;
  lastPage: number;
  hasNextPage: boolean;
  perPage: number;
}

interface ApiResponse {
  data: {
    Page: {
      pageInfo: PageInfo;
      media: Anime[];
    };
  };
}

// --- 定数 ---
const ANILIST_API_URL = 'https://graphql.anilist.co';
const CURRENT_YEAR = new Date().getFullYear();
const PRESET_YEARS = [5, 10, 20];

// --- ヘルパー関数 ---
const getCurrentSeason = (): 'WINTER' | 'SPRING' | 'SUMMER' | 'FALL' => {
  const month = new Date().getMonth();
  if (month >= 0 && month <= 2) return 'WINTER';
  if (month >= 3 && month <= 5) return 'SPRING';
  if (month >= 6 && month <= 8) return 'SUMMER';
  return 'FALL';
};

const formatSeason = (season: string): string => {
  switch (season) {
    case 'WINTER': return '冬';
    case 'SPRING': return '春';
    case 'SUMMER': return '夏';
    case 'FALL': return '秋';
    default: return '';
  }
}

// --- GraphQL クエリ ---
const ANIME_QUERY = `
  query ($season: MediaSeason, $seasonYear: Int, $page: Int, $perPage: Int) {
    Page(page: $page, perPage: $perPage) {
      media(season: $season, seasonYear: $seasonYear, type: ANIME, sort: POPULARITY_DESC) {
        id
        title { romaji english native }
        coverImage { large color }
        genres
        averageScore
        siteUrl
        startDate { year month day }
        endDate { year month day }
        trailer { id site thumbnail }
        externalLinks { id url site }
        studios { nodes { id name isAnimationStudio } }
        characters(sort: ROLE, perPage: 25) {
          edges {
            role
            node { id name { full native } image { large } }
            voiceActors(language: JAPANESE, sort: RELEVANCE) {
              id name { full native } image { large }
            }
          }
        }
      }
    }
  }
`;

// --- コンポーネント ---

const Spinner: React.FC = () => (
  <div className="flex justify-center items-center p-8">
    <div className="animate-spin rounded-full h-16 w-16 border-b-4 border-blue-500"></div>
  </div>
);

const AnimeCard: React.FC<{ anime: Anime; onClick: () => void }> = ({ anime, onClick }) => {
  const mainStudio = anime.studios.nodes.find(studio => studio.isAnimationStudio) || anime.studios.nodes[0];

  return (
    <button
      onClick={onClick}
      className="bg-gray-800 rounded-lg overflow-hidden shadow-lg transform transition-transform duration-300 hover:scale-105 hover:shadow-2xl flex flex-col text-left"
    >
      <img
        src={anime.coverImage.large}
        alt={anime.title.native}
        className="w-full h-72 object-cover"
        onError={(e) => {
          const target = e.target as HTMLImageElement;
          target.onerror = null;
          target.src = `https://placehold.co/400x600/1F2937/FFFFFF?text=${encodeURIComponent(anime.title.native)}`;
        }}
      />
      <div className="p-4 flex flex-col flex-grow">
        <h3 className="text-lg font-bold text-white mb-2" title={anime.title.native}>
          {anime.title.native}
        </h3>
        <div className="mt-auto text-sm text-gray-400 truncate" title={mainStudio?.name || 'N/A'}>
          {mainStudio?.name || 'N/A'}
        </div>
      </div>
    </button>
  );
};


const AnimeModal: React.FC<{ anime: Anime; onClose: () => void }> = ({ anime, onClose }) => {
  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) onClose();
  };

  const mainStudio = anime.studios.nodes.find(studio => studio.isAnimationStudio) || anime.studios.nodes[0];
  const mainCharacters = anime.characters.edges.filter(e => e.role === 'MAIN');
  const youtubeTrailer = anime.trailer && anime.trailer.site === 'youtube' ? anime.trailer : null;

  const dAnimeStoreLink = anime.externalLinks?.find(link => link.site === 'dAnime Store');
  const dAnimeStoreSearchUrl = `https://animestore.docomo.ne.jp/animestore/sch_pc?searchKey=${encodeURIComponent(anime.title.native)}`;

  const otherFilteredLinks = anime.externalLinks?.filter(
    link => !['Bilibili TV', 'Crunchyroll', 'dAnime Store'].includes(link.site)
  ) || [];

  const formatDate = (date: FuzzyDate) => {
    if (!date || !date.year) return '不明';
    let str = `${date.year}年`;
    if (date.month) str += ` ${date.month}月`;
    if (date.day) str += ` ${date.day}日`;
    return str;
  };

  const broadcastPeriod = `${formatDate(anime.startDate)}～${formatDate(anime.endDate)}`;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-70 z-50 flex justify-center items-center p-4" onClick={handleBackdropClick}>
      <div className="bg-gray-800 rounded-lg shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto relative animate-fade-in-up">
        <button onClick={onClose} className="absolute top-3 right-3 text-gray-400 hover:text-white z-10">
          <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
        </button>
        <div className="flex flex-col md:flex-row">
          <div className="md:w-1/3 flex-shrink-0">
            <img src={anime.coverImage.large} alt={anime.title.native} className="w-full h-full object-cover rounded-t-lg md:rounded-l-lg md:rounded-t-none" />
          </div>
          <div className="p-6 md:w-2/3">
            <h2 className="text-3xl font-bold text-white mb-1">{anime.title.native}</h2>
            <p className="text-gray-400 mb-6">{anime.title.romaji}</p>

            <div className="mb-6">
              <h3 className="text-xl font-semibold text-blue-300 mb-3 border-b-2 border-blue-300/30 pb-1">トレイラー</h3>
              {youtubeTrailer ? (
                <div className="aspect-video w-full">
                  <iframe
                    className="w-full h-full rounded-lg"
                    src={`https://www.youtube.com/embed/${youtubeTrailer.id}`}
                    title="Anime Trailer"
                    frameBorder="0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  ></iframe>
                </div>
              ) : (
                <p className="text-gray-400">利用可能なトレイラーはありません。</p>
              )}
            </div>

            <div className="mb-6">
              <h3 className="text-xl font-semibold text-blue-300 mb-3 border-b-2 border-blue-300/30 pb-1">主要キャラクター</h3>
              {mainCharacters.length > 0 ? (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {mainCharacters.map(e => (
                    <div key={e.node.id} className="flex items-center bg-gray-700/50 p-2 rounded-lg">
                      <img src={e.node.image.large} alt={e.node.name.native} className="w-12 h-12 rounded-full object-cover mr-3" />
                      <div>
                        <p className="font-semibold text-white">{e.node.name.native}</p>
                        <p className="text-sm text-gray-400">{e.voiceActors[0]?.name.native || 'N/A'}</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-gray-400">キャラクター情報はありません。</p>
              )}
            </div>

            <div className="flex flex-col gap-2 text-sm mb-6">
              <div><strong>放送期間:</strong> <span className="text-gray-300">{broadcastPeriod}</span></div>
              <div><strong>スタジオ:</strong> <span className="text-gray-300">{mainStudio?.name || 'N/A'}</span></div>
              <div><strong>スコア:</strong> <span className="text-yellow-400 font-bold">{anime.averageScore ? `${anime.averageScore} / 100` : 'N/A'}</span></div>
            </div>

            <div className="mb-6">
              <h3 className="text-xl font-semibold text-blue-300 mb-3 border-b-2 border-blue-300/30 pb-1">公式サイト・SNS</h3>
              <div className="flex flex-wrap gap-3">
                <a
                  href={dAnimeStoreLink ? dAnimeStoreLink.url : dAnimeStoreSearchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-orange-500 text-white font-medium py-2 px-4 rounded-lg hover:bg-orange-600 transition-colors text-sm"
                >
                  {dAnimeStoreLink ? 'dアニメストア' : 'dアニメストアで探す'}
                </a>
                {otherFilteredLinks.map(link => (
                  <a
                    key={link.id}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bg-gray-700 text-white font-medium py-2 px-4 rounded-lg hover:bg-gray-600 transition-colors text-sm"
                  >
                    {link.site}
                  </a>
                ))}
              </div>
            </div>

            <a href={anime.siteUrl} target="_blank" rel="noopener noreferrer" className="inline-block mt-auto bg-blue-600 text-white font-bold py-2 px-4 rounded-lg hover:bg-blue-700 transition-colors">
              AniListで見る
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};

export default function App() {
  const [yearOffset, setYearOffset] = useState<number>(10);
  const [customYearInput, setCustomYearInput] = useState<string>('');
  const [animeList, setAnimeList] = useState<Anime[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedAnime, setSelectedAnime] = useState<Anime | null>(null);

  const targetDateInfo = useMemo(() => ({
    year: CURRENT_YEAR - yearOffset,
    season: getCurrentSeason()
  }), [yearOffset]);

  useEffect(() => {
    const fetchAnime = async () => {
      setLoading(true);
      setError(null);
      setAnimeList([]);
      try {
        const response = await axios.post<ApiResponse>(ANILIST_API_URL, {
          query: ANIME_QUERY,
          variables: {
            season: targetDateInfo.season,
            seasonYear: targetDateInfo.year,
            page: 1,
            perPage: 50,
          },
        });
        if (response.data.data.Page.media) {
          setAnimeList(response.data.data.Page.media);
        } else {
          setError("指定された条件のアニメが見つかりませんでした。");
        }
      } catch (err) {
        setError('データの取得に失敗しました。');
      } finally {
        setLoading(false);
      }
    };
    fetchAnime();
  }, [targetDateInfo]);

  const handleCustomYearSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const year = parseInt(customYearInput, 10);
    if (!isNaN(year) && year > 0) {
      setYearOffset(year);
      setCustomYearInput('');
    }
  };

  return (
    <div className="bg-gray-900 text-white min-h-screen font-sans">
      <div className="container mx-auto px-4 py-8">
        <header className="text-center mb-8 md:mb-12">
          <h1 className="text-4xl md:text-5xl font-extrabold mb-2 bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-purple-500">
            アニメ・タイムマシン
          </h1>
          <p className="text-gray-400 text-lg">
            過去のあの頃、どんなアニメが放送されていた？
          </p>
        </header>

        <div className="max-w-2xl mx-auto mb-8 p-4 bg-gray-800/50 rounded-lg flex flex-col items-center gap-4">
          <div className="flex flex-wrap justify-center gap-3">
            {PRESET_YEARS.map(year => (
              <button key={year} onClick={() => setYearOffset(year)}
                className={`px-6 py-2 text-base font-semibold rounded-lg transition-colors ${yearOffset === year ? 'bg-blue-600 shadow-lg' : 'bg-gray-700 hover:bg-gray-600'}`}>
                {year}年前
              </button>
            ))}
          </div>
          <div className="w-full border-t border-gray-700 my-2"></div>
          <form onSubmit={handleCustomYearSearch} className="flex justify-center items-center gap-2 w-full max-w-sm">
            <input type="number" min="1" value={customYearInput} onChange={(e) => setCustomYearInput(e.target.value)}
              placeholder="年数を入力 (例: 13)"
              className="bg-gray-700 border border-gray-600 rounded-lg focus:ring-blue-500 block w-full p-2.5" />
            <button type="submit" disabled={!customYearInput || parseInt(customYearInput, 10) <= 0}
              className="px-5 py-2.5 font-medium bg-blue-700 rounded-lg hover:bg-blue-800 focus:ring-4 focus:ring-blue-300 disabled:opacity-50">
              検索
            </button>
          </form>
          <p className="text-lg font-medium mt-4">
            現在 <span className="text-xl font-bold text-blue-400 px-3 py-1 bg-gray-700 rounded-md">{targetDateInfo.year}年 {formatSeason(targetDateInfo.season)}</span> のアニメを表示中
          </p>
        </div>

        <main>
          {loading && <Spinner />}
          {error && <p className="text-center text-red-400 text-xl bg-red-900/50 p-4 rounded-lg">{error}</p>}
          {!loading && !error && animeList.length === 0 && (
            <p className="text-center text-gray-400 text-xl bg-gray-800 p-4 rounded-lg">この時期の情報は見つかりませんでした。</p>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 md:gap-6">
            {animeList.map((anime) => (
              <AnimeCard key={anime.id} anime={anime} onClick={() => setSelectedAnime(anime)} />
            ))}
          </div>
        </main>

        {selectedAnime && <AnimeModal anime={selectedAnime} onClose={() => setSelectedAnime(null)} />}

        <footer className="text-center mt-12 text-gray-500">
          <p>Powered by <a href="https://anilist.co" target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">AniList API</a>.</p>
        </footer>
      </div>
    </div>
  );
}