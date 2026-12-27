import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Upload,
  Video,
  RefreshCw,
  Trash2,
  Pencil,
  X,
  Eye,
  EyeOff,
  Star,
  Play,
  Film
} from 'lucide-react';

import AdminNavbar from '../components/AdminNavbar';
import '../styles/AdminVideos.css';

const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://127.0.0.1:5000'
).replace(/\/$/, '');

const CATEGORIES = [
  'Walks',
  'Events',
  'Workouts',
  'Community'
];

const emptyForm = {
  title: '',
  description: '',
  category: 'Community',
  source_type: 'youtube',
  youtube_url: '',
  is_featured: false,
  is_published: true
};

function AdminVideos() {
  const navigate = useNavigate();

  const [videos, setVideos] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [videoFile, setVideoFile] = useState(null);
  const [thumbnailFile, setThumbnailFile] = useState(null);
  const [thumbnailPreview, setThumbnailPreview] = useState('');
  const [editingVideo, setEditingVideo] = useState(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const token = localStorage.getItem('twc_member_token');

  const requestHeaders = {
    Authorization: `Bearer ${token}`
  };

  const loadVideos = async () => {
    if (!token) {
      navigate('/login', { replace: true });
      return;
    }

    setLoading(true);
    setError('');

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/videos/admin`,
        { headers: requestHeaders }
      );

      const result = await response.json();

      if (response.status === 401 || response.status === 403) {
        navigate('/login', { replace: true });
        return;
      }

      if (!response.ok) {
        throw new Error(result.message || result.msg || 'Unable to load videos.');
      }

      setVideos(result.videos || []);
    } catch (err) {
      setError(err.message || 'Unable to connect to the server.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVideos();
  }, []);

  useEffect(() => {
    return () => {
      if (thumbnailPreview.startsWith('blob:')) {
        URL.revokeObjectURL(thumbnailPreview);
      }
    };
  }, [thumbnailPreview]);

  const resetForm = () => {
    setForm(emptyForm);
    setVideoFile(null);
    setThumbnailFile(null);
    setThumbnailPreview('');
    setEditingVideo(null);

    const videoInput = document.getElementById('admin-video-file');
    const thumbnailInput = document.getElementById('admin-video-thumbnail');

    if (videoInput) videoInput.value = '';
    if (thumbnailInput) thumbnailInput.value = '';
  };

  const handleVideoFileChange = (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    const allowedTypes = [
      'video/mp4',
      'video/webm',
      'video/quicktime'
    ];

    const extensionAllowed = /\.(mp4|webm|mov)$/i.test(file.name);

    if (!allowedTypes.includes(file.type) && !extensionAllowed) {
      setError('Please select an MP4, WEBM or MOV video.');
      event.target.value = '';
      setVideoFile(null);
      return;
    }

    if (file.size > 100 * 1024 * 1024) {
      setError('The video must not exceed 100 MB.');
      event.target.value = '';
      setVideoFile(null);
      return;
    }

    setError('');
    setVideoFile(file);
  };

  const handleThumbnailChange = (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp'
    ];

    if (!allowedTypes.includes(file.type)) {
      setError('Thumbnail must be JPG, PNG or WEBP.');
      event.target.value = '';
      return;
    }

    if (file.size > 8 * 1024 * 1024) {
      setError('The thumbnail must not exceed 8 MB.');
      event.target.value = '';
      return;
    }

    setError('');
    setThumbnailFile(file);
    setThumbnailPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!form.title.trim()) {
      setError('Please enter a video title.');
      return;
    }

    if (!editingVideo && form.source_type === 'youtube' && !form.youtube_url.trim()) {
      setError('Please enter a YouTube video link.');
      return;
    }

    if (!editingVideo && form.source_type === 'upload' && !videoFile) {
      setError('Please select a video file to upload.');
      return;
    }

    setSaving(true);
    setError('');
    setMessage('');

    try {
      const data = new FormData();

      data.append('title', form.title.trim());
      data.append('description', form.description);
      data.append('category', form.category);
      data.append('is_featured', String(form.is_featured));
      data.append('is_published', String(form.is_published));

      if (!editingVideo) {
        if (form.source_type === 'youtube') {
          data.append('youtube_url', form.youtube_url.trim());
        } else {
          data.append('video_file', videoFile);
        }
      }

      if (thumbnailFile) {
        data.append('thumbnail_file', thumbnailFile);
      }

      const response = await fetch(
        editingVideo
          ? `${API_BASE_URL}/api/videos/${editingVideo.id}`
          : `${API_BASE_URL}/api/videos/`,
        {
          method: editingVideo ? 'PUT' : 'POST',
          headers: requestHeaders,
          body: data
        }
      );

      const result = await response.json();

      if (response.status === 401 || response.status === 403) {
        navigate('/login', { replace: true });
        return;
      }

      if (!response.ok) {
        throw new Error(result.message || result.msg || 'Unable to save video.');
      }

      setMessage(
        editingVideo
          ? 'Video details updated successfully.'
          : 'Video added successfully.'
      );

      resetForm();
      await loadVideos();
    } catch (err) {
      setError(err.message || 'Unable to save video.');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (video) => {
    setEditingVideo(video);
    setVideoFile(null);
    setThumbnailFile(null);
    setThumbnailPreview('');

    setForm({
      title: video.title || '',
      description: video.description || '',
      category: video.category || 'Community',
      source_type: video.source_type || 'youtube',
      youtube_url: '',
      is_featured: Boolean(video.is_featured),
      is_published: Boolean(video.is_published)
    });

    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (video) => {
    const confirmed = window.confirm(
      `Delete "${video.title}"? This cannot be undone.`
    );

    if (!confirmed) return;

    setError('');
    setMessage('');

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/videos/${video.id}`,
        {
          method: 'DELETE',
          headers: requestHeaders
        }
      );

      const result = await response.json();

      if (response.status === 401 || response.status === 403) {
        navigate('/login', { replace: true });
        return;
      }

      if (!response.ok) {
        throw new Error(result.message || result.msg || 'Unable to delete video.');
      }

      setMessage('Video deleted successfully.');

      if (editingVideo?.id === video.id) {
        resetForm();
      }

      await loadVideos();
    } catch (err) {
      setError(err.message || 'Unable to delete video.');
    }
  };

  const getYoutubeEmbedUrl = (video) => {
    if (!video.youtube_id) return '';
    return `https://www.youtube-nocookie.com/embed/${video.youtube_id}`;
  };

  const getThumbnail = (video) => {
    return video.thumbnail_url || (
      video.youtube_id
        ? `https://img.youtube.com/vi/${video.youtube_id}/hqdefault.jpg`
        : ''
    );
  };

  return (
    <main className="admin-videos-page">
      <header className="admin-videos-header">
        <button
          type="button"
          className="videos-back-button"
          onClick={() => navigate('/admin-dashboard')}
        >
          <ArrowLeft size={18} />
          ADMIN DASHBOARD
        </button>

        <div>
          <span>THIKA WALKING CLUB</span>
          <h1>VIDEO MANAGER</h1>
          <p>Manage YouTube videos and video uploads displayed on your website.</p>
        </div>
      </header>

      <AdminNavbar />

      <div className="admin-videos-content">
        {error && (
          <div className="videos-alert error">{error}</div>
        )}

        {message && (
          <div className="videos-alert success">{message}</div>
        )}

        <section className="video-form-card">
          <div className="videos-section-heading">
            <div>
              <span>WEBSITE MEDIA</span>
              <h2>
                {editingVideo ? 'Edit Video Details' : 'Add a New Video'}
              </h2>
            </div>
            <Video size={32} />
          </div>

          <form onSubmit={handleSubmit} className="admin-video-form">
            <label>
              Video Title
              <input
                type="text"
                value={form.title}
                onChange={(event) => setForm({
                  ...form,
                  title: event.target.value
                })}
                maxLength={200}
                placeholder="e.g. TWC Community Walk"
                required
              />
            </label>

            <label>
              Category
              <select
                value={form.category}
                onChange={(event) => setForm({
                  ...form,
                  category: event.target.value
                })}
              >
                {CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </label>

            <label className="video-description-field">
              Description
              <textarea
                value={form.description}
                onChange={(event) => setForm({
                  ...form,
                  description: event.target.value
                })}
                rows={4}
                maxLength={5000}
                placeholder="Tell visitors about this video..."
              />
            </label>

            {!editingVideo && (
              <div className="video-source-options">
                <strong>Video Source</strong>

                <div className="video-source-buttons">
                  <button
                    type="button"
                    className={form.source_type === 'youtube' ? 'active' : ''}
                    onClick={() => {
                      setForm({ ...form, source_type: 'youtube' });
                      setVideoFile(null);
                    }}
                  >
                    YouTube Link
                  </button>

                  <button
                    type="button"
                    className={form.source_type === 'upload' ? 'active' : ''}
                    onClick={() => {
                      setForm({ ...form, source_type: 'upload' });
                      setForm((previous) => ({
                        ...previous,
                        source_type: 'upload'
                      }));
                    }}
                  >
                    Upload Video
                  </button>
                </div>
              </div>
            )}

            {!editingVideo && form.source_type === 'youtube' && (
              <label className="video-full-field">
                YouTube Video URL
                <input
                  type="url"
                  value={form.youtube_url}
                  onChange={(event) => setForm({
                    ...form,
                    youtube_url: event.target.value
                  })}
                  placeholder="https://www.youtube.com/watch?v=..."
                />
                <small>
                  Paste a regular YouTube link, Shorts link or youtu.be link.
                </small>
              </label>
            )}

            {!editingVideo && form.source_type === 'upload' && (
              <label className="video-upload-area">
                <Upload size={34} />
                <strong>Choose a video file</strong>
                <span>MP4, WEBM or MOV · Maximum 100 MB</span>
                <input
                  id="admin-video-file"
                  type="file"
                  accept=".mp4,.webm,.mov,video/mp4,video/webm,video/quicktime"
                  onChange={handleVideoFileChange}
                />
                {videoFile && (
                  <small>Selected: {videoFile.name}</small>
                )}
              </label>
            )}

            <label className="video-upload-area">
              <Film size={30} />
              <strong>
                {editingVideo ? 'Change Video Thumbnail (Optional)' : 'Add a Custom Thumbnail (Optional)'}
              </strong>
              <span>JPG, PNG or WEBP · Maximum 8 MB</span>
              <input
                id="admin-video-thumbnail"
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                onChange={handleThumbnailChange}
              />
            </label>

            {thumbnailPreview && (
              <div className="video-thumbnail-preview">
                <img src={thumbnailPreview} alt="Selected video thumbnail" />
              </div>
            )}

            {editingVideo && (
              <div className="video-current-source">
                <strong>Current video source</strong>
                <p>
                  {editingVideo.source_type === 'youtube'
                    ? 'YouTube video'
                    : `Uploaded file: ${editingVideo.original_filename || 'Cloudinary video'}`}
                </p>
                <small>
                  The original video source cannot be changed while editing.
                  Delete and add the video again to use a different source.
                </small>
              </div>
            )}

            <label className="video-toggle">
              <input
                type="checkbox"
                checked={form.is_featured}
                onChange={(event) => setForm({
                  ...form,
                  is_featured: event.target.checked
                })}
              />
              <Star size={17} />
              Feature this video on the homepage
            </label>

            <label className="video-toggle">
              <input
                type="checkbox"
                checked={form.is_published}
                onChange={(event) => setForm({
                  ...form,
                  is_published: event.target.checked
                })}
              />
              <Eye size={17} />
              Publish this video on the website
            </label>

            <div className="video-form-actions">
              <button
                type="submit"
                className="video-save-button"
                disabled={saving}
              >
                <Upload size={18} />
                {saving
                  ? 'SAVING...'
                  : editingVideo
                    ? 'SAVE VIDEO DETAILS'
                    : 'ADD VIDEO'}
              </button>

              {editingVideo && (
                <button
                  type="button"
                  className="video-cancel-button"
                  onClick={resetForm}
                >
                  <X size={17} />
                  CANCEL
                </button>
              )}
            </div>
          </form>
        </section>

        <section className="admin-video-library">
          <div className="videos-section-heading">
            <div>
              <span>YOUR WEBSITE COLLECTION</span>
              <h2>Video Library ({videos.length})</h2>
            </div>

            <button
              type="button"
              className="videos-refresh-button"
              onClick={loadVideos}
              disabled={loading}
            >
              <RefreshCw size={17} />
              REFRESH
            </button>
          </div>

          {loading ? (
            <p className="videos-empty">Loading your video library...</p>
          ) : videos.length === 0 ? (
            <div className="videos-empty">
              <Video size={45} />
              <h3>No videos added yet</h3>
              <p>Add your first YouTube video or upload a video file above.</p>
            </div>
          ) : (
            <div className="admin-videos-grid">
              {videos.map((video) => (
                <article className="admin-video-card" key={video.id}>
                  <div className="admin-video-preview">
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
                      />
                    )}

                    <span className={
                      video.is_published
                        ? 'video-status published'
                        : 'video-status unpublished'
                    }>
                      {video.is_published ? 'PUBLISHED' : 'HIDDEN'}
                    </span>
                  </div>

                  <div className="admin-video-details">
                    <div className="video-card-tags">
                      <span>{video.category}</span>
                      <span>{video.source_type === 'youtube' ? 'YOUTUBE' : 'UPLOAD'}</span>
                      {video.is_featured && <span className="featured-tag">FEATURED</span>}
                    </div>

                    <h3>{video.title}</h3>

                    <p>
                      {video.description || 'No description added.'}
                    </p>

                    <div className="video-card-actions">
                      <button
                        type="button"
                        onClick={() => handleEdit(video)}
                      >
                        <Pencil size={15} />
                        EDIT
                      </button>

                      <button
                        type="button"
                        className="video-delete-button"
                        onClick={() => handleDelete(video)}
                      >
                        <Trash2 size={15} />
                        DELETE
                      </button>
                    </div>

                    <div className="video-card-footer">
                      {video.is_published ? (
                        <><Eye size={15} /> Visible to website visitors</>
                      ) : (
                        <><EyeOff size={15} /> Hidden from visitors</>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

export default AdminVideos;
