import React, { useState } from 'react';

const CAMPUS_VIDEOS = [
  {
    id: 'tour-quad',
    title: 'Campus Aerial & Innovation Quad Tour',
    src: '/videos/campus-tour.webm',
    poster: '/images/campus-hero.jpg',
    duration: '0:08 Loop Tour',
    summary: 'Walk through the Main Academic Block, sunlit Innovation Quad courtyard, and Tech Auditorium.',
    targetTab: 'facilities',
    cta: 'Explore Campus Facilities →',
  },
  {
    id: 'tour-labs',
    title: 'Central Smart Library & AI Engineering Labs',
    src: '/videos/library-labs-tour.webm',
    poster: '/images/campus-library.jpg',
    duration: '0:08 Loop Tour',
    summary: 'Inside the Central Digital Library, Robotics & AI GPU Labs, and interactive lecture studios.',
    targetTab: 'lab',
    cta: 'Book Lab Hardware →',
  },
  {
    id: 'tour-life',
    title: 'Canteen Lounge, Hostels & Sports Complex',
    src: '/videos/hostel-sports-tour.webm',
    poster: '/images/campus-canteen.jpg',
    duration: '0:08 Loop Tour',
    summary: 'Preview campus dining, residential hostels, and outdoor athletic courts & shuttle hub.',
    targetTab: 'canteen',
    cta: 'Open Canteen & Wallet →',
  },
];

const CAMPUS_PHOTOS = [
  {
    id: 'hero',
    src: '/images/campus-hero.jpg',
    title: 'Main Academic Plaza',
    cat: 'Academics',
    desc: 'Central university quadrangle connecting lecture halls, admin wing, and Innovation Center.',
    tab: 'overview',
  },
  {
    id: 'quad',
    src: '/images/campus-quad.jpg',
    title: 'Student Innovation Quad',
    cat: 'Campus Life',
    desc: 'Collaborative outdoor workspace, shaded courtyard seating, and Wi-Fi enabled green zones.',
    tab: 'pulse',
  },
  {
    id: 'auditorium',
    src: '/images/campus-auditorium.jpg',
    title: 'Smart Auditorium & Seminar Hall',
    cat: 'Academics',
    desc: 'Acoustic auditorium for hackathons, guest keynotes, placement talks, and cultural fests.',
    tab: 'pulse',
  },
  {
    id: 'library',
    src: '/images/campus-library.jpg',
    title: 'Central Smart Library',
    cat: 'Academics',
    desc: 'Multi-floor quiet reading zones, digital RFID issue desk, and reference shelves.',
    tab: 'library',
  },
  {
    id: 'lab',
    src: '/images/campus-lab.jpg',
    title: 'AI, IoT & Robotics Labs',
    cat: 'Academics',
    desc: 'RTX GPU compute clusters, ESP32/Arduino benches, 3D printers, and cloud security rigs.',
    tab: 'lab',
  },
  {
    id: 'classroom',
    src: '/images/campus-classroom.jpg',
    title: 'Smart Lecture Studios',
    cat: 'Academics',
    desc: 'QR/session-code smart attendance classrooms for Computer Science & Engineering cohorts.',
    tab: 'attendance',
  },
  {
    id: 'canteen',
    src: '/images/campus-canteen.jpg',
    title: 'Campus Canteen & Cafe',
    cat: 'Campus Life',
    desc: 'Cashless wallet dining lounge serving breakfast, south Indian meals, snacks, and coffee.',
    tab: 'canteen',
  },
  {
    id: 'hostel',
    src: '/images/campus-hostel.jpg',
    title: 'Residential Hostel Courtyard',
    cat: 'Campus Life',
    desc: 'Student residence blocks with green lawns, cycle racks, and 24/7 maintenance support.',
    tab: 'facilities',
  },
  {
    id: 'facilities',
    src: '/images/campus-facilities.jpg',
    title: 'Sports Complex & Shuttle Hub',
    cat: 'Campus Life',
    desc: 'Badminton courts, athletics track, medical bay, and live electric campus shuttles.',
    tab: 'facilities',
  },
];

export default function CampusMediaShowcase({ onSwitchTab }) {
  const [activeVideoIdx, setActiveVideoIdx] = useState(0);
  const [photoFilter, setPhotoFilter] = useState('All');
  const [lightboxIdx, setLightboxIdx] = useState(null);

  const activeVideo = CAMPUS_VIDEOS[activeVideoIdx] || CAMPUS_VIDEOS[0];
  const filteredPhotos =
    photoFilter === 'All' ? CAMPUS_PHOTOS : CAMPUS_PHOTOS.filter((p) => p.cat === photoFilter);

  const lightboxPhoto = lightboxIdx !== null ? filteredPhotos[lightboxIdx] : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Interactive Virtual Campus Video Tour */}
      <div className="card">
        <div className="flex-between" style={{ marginBottom: 12 }}>
          <div>
            <h2>Interactive Smart Campus Virtual Video Tour</h2>
            <p className="muted">Switch tour chapters below to preview campus blocks, labs, library, and student life.</p>
          </div>
          <span className="badge badge-info">{activeVideo.duration}</span>
        </div>

        <div className="video-tour-grid">
          <div className="video-player-frame">
            <video
              key={activeVideo.src}
              src={activeVideo.src}
              poster={activeVideo.poster}
              controls
              autoPlay
              muted
              loop
              playsInline
              className="campus-video-el"
            />
            <div className="flex-between" style={{ padding: '10px 12px', background: 'var(--surface-alt)' }}>
              <div>
                <strong style={{ fontSize: 14 }}>{activeVideo.title}</strong>
                <div className="muted">{activeVideo.summary}</div>
              </div>
              {onSwitchTab && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onSwitchTab(activeVideo.targetTab)}
                >
                  {activeVideo.cta}
                </button>
              )}
            </div>
          </div>

          <div className="video-playlist">
            {CAMPUS_VIDEOS.map((vid, idx) => (
              <button
                key={vid.id}
                type="button"
                className={`video-chapter-btn ${idx === activeVideoIdx ? 'active' : ''}`}
                onClick={() => setActiveVideoIdx(idx)}
              >
                <img src={vid.poster} alt={vid.title} className="video-chapter-thumb" />
                <div style={{ textAlign: 'left', flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{vid.title}</div>
                  <div className="muted" style={{ fontSize: 11.5 }}>{vid.summary}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Filterable 9-Photo Interactive Campus Gallery */}
      <div className="card">
        <div className="flex-between" style={{ marginBottom: 12 }}>
          <div>
            <h2>Interactive Campus Photo Explorer ({filteredPhotos.length} Photos)</h2>
            <p className="muted">Click any photo to zoom in or jump straight to that facility.</p>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {['All', 'Academics', 'Campus Life'].map((cat) => (
              <button
                key={cat}
                type="button"
                className={`btn btn-sm ${photoFilter === cat ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => {
                  setPhotoFilter(cat);
                  setLightboxIdx(null);
                }}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="campus-gallery-grid">
          {filteredPhotos.map((photo, idx) => (
            <div key={photo.id} className="campus-photo-card interactive-photo-card">
              <div style={{ position: 'relative', cursor: 'pointer' }} onClick={() => setLightboxIdx(idx)}>
                <img src={photo.src} alt={photo.title} className="campus-photo-thumb" />
                <span className="photo-zoom-pill">🔍 Zoom</span>
              </div>
              <div className="campus-photo-body">
                <div className="flex-between">
                  <div className="campus-photo-title">{photo.title}</div>
                  <span className="badge badge-info">{photo.cat}</span>
                </div>
                <div className="campus-photo-meta" style={{ marginTop: 4 }}>{photo.desc}</div>
                {onSwitchTab && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ marginTop: 8, width: '100%' }}
                    onClick={() => onSwitchTab(photo.tab)}
                  >
                    Open Section →
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {lightboxPhoto && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightboxIdx(null);
          }}
        >
          <div className="lightbox-card">
            <img src={lightboxPhoto.src} alt={lightboxPhoto.title} className="lightbox-img" />
            <div style={{ padding: 16 }}>
              <div className="flex-between">
                <div>
                  <h3>{lightboxPhoto.title}</h3>
                  <p className="muted">{lightboxPhoto.desc}</p>
                </div>
                <span className="badge badge-info">{lightboxPhoto.cat}</span>
              </div>
              <div className="flex-between" style={{ marginTop: 14 }}>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setLightboxIdx((lightboxIdx - 1 + filteredPhotos.length) % filteredPhotos.length)}
                  >
                    ← Previous
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setLightboxIdx((lightboxIdx + 1) % filteredPhotos.length)}
                  >
                    Next →
                  </button>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {onSwitchTab && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        const target = lightboxPhoto.tab;
                        setLightboxIdx(null);
                        onSwitchTab(target);
                      }}
                    >
                      Go to Section →
                    </button>
                  )}
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setLightboxIdx(null)}>
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
