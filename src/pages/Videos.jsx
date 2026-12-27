import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Video,
  Play,
  ArrowRight,
  Filter
} from 'lucide-react';

import '../styles/Videos.css';

const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://127.0.0.1:5000'
).replace(/\/$/, '');

const CATEGORIES = [
  'All',
  'Walks',
  'Events',
  'Workouts',
  'Community'
];

function Videos() {
  const [videos, setVideos] = useState([]);
  const [activeCategory, setActiveCategory] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadVideos = async () => {
      setLoading(true);
      setError('');

      try {
        const response = await fetch(`${API_BASE_URL}/api/videos/`);
        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.message || 'Unable to load videos.');
        }

        setVideos(result.videos || []);
      } catch (err) {
        setError(err.message || 'Unable to connect to the server.');
      } finally {
        setLoading(false);
      }
    };

    loadVideos();
  }, []);

  const filteredVideos = activeCategory === 'All'
    ? videos
    : videos.filter((video) => video.category === activeCategory);

  const getThumbnail = (video) => {
    return video.thumbnail_url || (
      video.youtube_id
        ? `https://img.youtube.com/vi/${video.youtube_id}/hqdefault.jpg`
        : ''
    );
  };

  const getYoutubeEmbedUrl = (video) => {
    if (!video.youtube_id) return '';
    return `https://www.youtube-nocookie.com/embed/${video.youtube_id}`;
  };

  return (
    <main className="twc-videos-page">
      <section className="videos-hero">
        <div className="videos-hero-content">
          <span className="eyebrow">THIKA WALKING CLUB MEDIA</span>

          <h1>
            OUR STORIES.
            <span> OUR MOVEMENT.</span>
          </h1>

          <p>
            Relive our walks, events, workouts and community moments.
            Every video captures a little more of the TWC experience.
          </p>

          <a href="#video-library" className="videos-hero-button">
            EXPLORE VIDEOS <ArrowRight size={18} />
          </a>
        </div>
      </section>

      <section className="videos-library-section" id="video-library">
        <div className="videos-page-heading">
          <span className="eyebrow">WATCH AND EXPERIENCE</span>
          <h2>THE TWC <span>VIDEO LIBRARY.</span></h2>
          <p>
            From the trails to our community celebrations,
            discover life at Thika Walking Club.
          </p>
        </div>

        <div className="videos-category-filter">
          <div className="videos-filter-label">
            <Filter size={18} />
            FILTER BY CATEGORY
          </div>

          <div className="videos-category-buttons">
            {CATEGORIES.map((category) => (
              <button
                key={category}
                type="button"
                className={activeCategory === category ? 'active' : ''}
                onClick={() => setActiveCategory(category)}
              >
                {category}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="videos-page-empty">
            <Video size={42} />
            <p>Loading TWC videos...</p>
          </div>
        ) : error ? (
          <div className="videos-page-empty error">
            <p>{error}</p>
          </div>
        ) : filteredVideos.length === 0 ? (
          <div className="videos-page-empty">
            <Video size={45} />
            <h3>No videos available in this category yet.</h3>
            <p>Check back soon for more TWC moments.</p>
          </div>
        ) : (
          <div className="public-videos-grid">
            {filteredVideos.map((video) => (
              <article className="public-video-card" key={video.id}>
                <div className="public-video-player">
                  {video.source_type === 'youtube' ? (
                    <iframe
                      src={getYoutubeEmbedUrl(video)}
                      title={video.title}
                      loading="lazy"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      referrerPolicy="strict-origin-when-cross-origin"
                      allowFullScreen
                    />
                  ) : (
                    <video
                      src={video.video_url}
                      poster={getThumbnail(video) || undefined}
                      controls
                      preload="metadata"
                      playsInline
                    />
                  )}
                </div>

                <div className="public-video-details">
                  <span className="public-video-category">
                    {video.category}
                  </span>

                  <h3>{video.title}</h3>

                  {video.description && (
                    <p>{video.description}</p>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="videos-community-cta">
        <div>
          <span className="eyebrow">BE PART OF THE EXPERIENCE</span>
          <h2>YOUR NEXT STORY STARTS WITH TWC.</h2>
          <p>
            Join our community and create memorable experiences
            through movement, connection and wellness.
          </p>
        </div>

        <Link to="/register">
          JOIN THE COMMUNITY <ArrowRight size={18} />
        </Link>
      </section>
    </main>
  );
}

export default Videos;

