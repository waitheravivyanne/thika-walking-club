import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Eye,
  Users,
  CalendarDays,
  TrendingUp,
  RefreshCw,
  BarChart3,
  Globe
} from 'lucide-react';

import AdminNavbar from '../components/AdminNavbar';
import '../styles/AdminAnalytics.css';

const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://127.0.0.1:5000'
).replace(/\/$/, '');

function AdminAnalytics() {
  const navigate = useNavigate();

  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = async () => {
    const token = localStorage.getItem('twc_member_token');

    if (!token) {
      navigate('/login', { replace: true });
      return;
    }

    setLoading(true);
    setError('');

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/analytics/admin`,
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      if (response.status === 401 || response.status === 403) {
        navigate('/login', { replace: true });
        return;
      }

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || 'Unable to load website analytics.'
        );
      }

      setAnalytics(result);

    } catch (err) {
      setError(err.message || 'Unable to connect to the server.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, []);

  const summary = analytics?.summary || {};

  const statistics = [
    {
      label: 'TOTAL PAGE VIEWS',
      value: summary.total_page_views ?? 0,
      description: 'All recorded page views',
      icon: Eye
    },
    {
      label: 'UNIQUE BROWSERS',
      value: summary.unique_visitors_30_days ?? 0,
      description: 'Estimated browsers in 30 days',
      icon: Users
    },
    {
      label: "TODAY'S VISITS",
      value: summary.today_visits ?? 0,
      description: 'Page views recorded today',
      icon: CalendarDays
    },
    {
      label: 'LAST 7 DAYS',
      value: summary.last_7_days ?? 0,
      description: 'Page views over seven days',
      icon: TrendingUp
    },
    {
      label: 'LAST 30 DAYS',
      value: summary.last_30_days ?? 0,
      description: 'Page views over thirty days',
      icon: BarChart3
    }
  ];

  const dailyVisits = analytics?.daily_visits || [];

  const maximumViews = Math.max(
    1,
    ...dailyVisits.map((day) => day.page_views || 0)
  );

  const popularPages = analytics?.popular_pages || [];

  const formatDate = (dateString) => {
    return new Date(`${dateString}T00:00:00`).toLocaleDateString(
      'en-KE',
      {
        day: 'numeric',
        month: 'short'
      }
    );
  };

  return (
    <main className="admin-analytics">

      <header className="analytics-header">
        <div className="analytics-brand">
          <img
            src="/images/IMG-20261109-WA0019.jpg"
            alt="Thika Walking Club Logo"
          />

          <div>
            <span>THIKA WALKING CLUB</span>
            <h1>WEBSITE ANALYTICS</h1>
          </div>
        </div>
      </header>

      <AdminNavbar />

      <section className="analytics-content">

        <div className="analytics-welcome">
          <div>
            <span className="analytics-eyebrow">
              WEBSITE PERFORMANCE
            </span>

            <h2>Website Traffic Overview</h2>

            <p>
              Understand how visitors interact with the
              Thika Walking Club website.
            </p>
          </div>

          <button
            className="analytics-refresh"
            onClick={loadAnalytics}
            disabled={loading}
          >
            <RefreshCw size={17} />
            {loading ? 'LOADING...' : 'REFRESH'}
          </button>
        </div>

        {error && (
          <div className="analytics-message error">
            {error}
          </div>
        )}

        {loading && !analytics ? (
          <div className="analytics-loading">
            Loading website analytics...
          </div>
        ) : analytics ? (
          <>
            <div className="analytics-stat-grid">

              {statistics.map((stat) => {
                const Icon = stat.icon;

                return (
                  <div className="analytics-stat-card" key={stat.label}>
                    <div className="analytics-stat-top">
                      <span>{stat.label}</span>
                      <Icon size={23} />
                    </div>

                    <strong>
                      {Number(stat.value).toLocaleString('en-KE')}
                    </strong>

                    <p>{stat.description}</p>
                  </div>
                );
              })}

            </div>

            <section className="analytics-panel">

              <div className="analytics-panel-heading">
                <div>
                  <span>TRAFFIC REPORT</span>
                  <h3>Daily Website Visits</h3>
                </div>

                <span className="analytics-period">
                  LAST 30 DAYS
                </span>
              </div>

              {dailyVisits.length > 0 ? (
                <div className="analytics-chart">

                  <div className="analytics-chart-bars">
                    {dailyVisits.map((day) => {
                      const height = day.page_views > 0
                        ? Math.max(
                            4,
                            (day.page_views / maximumViews) * 100
                          )
                        : 0;

                      return (
                        <div
                          className="analytics-chart-column"
                          key={day.date}
                          title={`${formatDate(day.date)}: ${day.page_views} page views`}
                        >
                          <div className="analytics-bar-area">
                            <div
                              className="analytics-bar"
                              style={{ height: `${height}%` }}
                            />
                          </div>

                          <span>{formatDate(day.date)}</span>
                        </div>
                      );
                    })}
                  </div>

                </div>
              ) : (
                <p className="analytics-empty">
                  No daily visit information is available yet.
                </p>
              )}

              <p className="analytics-chart-note">
                Each bar represents the number of page views recorded
                on that day.
              </p>

            </section>

            <section className="analytics-panel">

              <div className="analytics-panel-heading">
                <div>
                  <span>POPULAR CONTENT</span>
                  <h3>Most Visited Pages</h3>
                </div>

                <Globe size={23} />
              </div>

              {popularPages.length > 0 ? (
                <div className="analytics-page-list">

                  {popularPages.map((page, index) => (
                    <div
                      className="analytics-page-row"
                      key={page.page}
                    >
                      <div className="analytics-page-name">
                        <span className="analytics-page-rank">
                          {index + 1}
                        </span>

                        <strong>{page.page}</strong>
                      </div>

                      <span className="analytics-page-views">
                        {Number(page.views).toLocaleString('en-KE')} views
                      </span>
                    </div>
                  ))}

                </div>
              ) : (
                <p className="analytics-empty">
                  No page views have been recorded yet.
                  Visit the public website to start collecting data.
                </p>
              )}

            </section>

            <div className="analytics-privacy-note">
              <Users size={19} />

              <p>
                <strong>Privacy-conscious reporting:</strong>
                {' '}Analytics uses anonymous browser identifiers.
                It does not display visitor names, email addresses
                or phone numbers.
              </p>
            </div>

          </>
        ) : null}

        <footer className="analytics-footer">
          THIKA WALKING CLUB • ADMINISTRATION PORTAL
        </footer>

      </section>

    </main>
  );
}

export default AdminAnalytics;
