/**
 * Matflix - Main Application
 * Handles initialization, UI interactions, and DOM management
 */

// App state
const app = {
    player: null,
    modal: null,
    searchActive: false,
    currentVideo: null
};

/**
 * Initialize the application
 */
function initApp() {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => setupApp());
    } else {
        setupApp();
    }
}

async function setupApp() {
    initNavbar();
    app.player = initPlayer();
    initModal();
    initSearch();

    // Scan for local videos and initialize data
    await initVideoData();

    // Now render content with discovered videos
    initHero();
    renderContent();
}

/**
 * Navbar scroll effect
 */
function initNavbar() {
    const navbar = document.querySelector('.navbar');
    if (!navbar) return;

    window.addEventListener('scroll', () => {
        if (window.scrollY > 50) {
            navbar.classList.add('scrolled');
        } else {
            navbar.classList.remove('scrolled');
        }
    });
}

/**
 * Hero section
 */
function initHero() {
    const hero = document.querySelector('.hero');
    if (!hero) return;

    const playBtn = hero.querySelector('.btn-play');
    const infoBtn = hero.querySelector('.btn-info');

    if (playBtn) {
        playBtn.addEventListener('click', () => {
            if (videoData.featured.video) {
                app.player.open(videoData.featured);
            } else {
                showDemoMessage();
            }
        });
    }

    if (infoBtn) {
        infoBtn.addEventListener('click', () => {
            openModal(videoData.featured);
        });
    }

    updateHeroContent(videoData.featured);
}

function updateHeroContent(video) {
    const titleEl = document.querySelector('.hero-title');
    const descEl = document.querySelector('.hero-description');
    const matchEl = document.querySelector('.hero-match');
    const yearEl = document.querySelector('.hero-year');
    const ratingEl = document.querySelector('.hero-rating');
    const durationEl = document.querySelector('.hero-duration');
    const bgImg = document.querySelector('.hero-background img');

    if (titleEl) titleEl.textContent = video.title;
    if (descEl) descEl.textContent = video.description;
    if (matchEl) matchEl.textContent = video.match;
    if (yearEl) yearEl.textContent = video.year;
    if (ratingEl) ratingEl.textContent = video.rating;
    if (durationEl) durationEl.textContent = video.duration;
    if (bgImg) bgImg.src = video.backdrop || video.thumbnail;
}

/**
 * Render content rows
 */
function renderContent() {
    const contentSection = document.querySelector('.content-section');
    if (!contentSection) return;

    contentSection.innerHTML = '';

    videoData.categories.forEach(category => {
        const row = createContentRow(category);
        contentSection.appendChild(row);
    });

    initCarousels();
}

function createContentRow(category) {
    const row = document.createElement('div');
    row.className = 'content-row';
    row.dataset.category = category.id;

    row.innerHTML = `
    <div class="row-header">
      <h2 class="row-title">
        ${category.title}
        <span class="explore">Explore All ›</span>
      </h2>
    </div>
    <div class="carousel-container">
      <button class="carousel-arrow left" aria-label="Scroll left">
        <svg viewBox="0 0 24 24" fill="currentColor"><path d="M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z"/></svg>
      </button>
      <div class="carousel hide-scrollbar">
        ${category.videos.map(video => createVideoCard(video, category.id === 'continue-watching')).join('')}
      </div>
      <button class="carousel-arrow right" aria-label="Scroll right">
        <svg viewBox="0 0 24 24" fill="currentColor"><path d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z"/></svg>
      </button>
    </div>
  `;

    return row;
}

function createVideoCard(video, showProgress = false) {
    const progressBar = showProgress && video.progress
        ? `<div class="video-card-progress"><div class="progress-fill" style="width: ${video.progress}%"></div></div>`
        : '';

    const hasVideo = video.video ? 'has-video' : '';

    // Build quality/HDR/audio badges
    let badges = '';
    if (video.sourceQuality) {
        badges += `<span class="card-badge quality-tag">${video.sourceQuality}</span>`;
    }
    if (video.isHDR) {
        badges += '<span class="card-badge hdr-tag">HDR</span>';
    }
    if (video.audioChannels >= 6) {
        badges += '<span class="card-badge surround-tag">5.1</span>';
    }
    const badgesHtml = badges ? `<div class="video-card-badges">${badges}</div>` : '';

    return `
    <div class="video-card ${hasVideo}" data-video-id="${video.id}" onclick="handleCardClick('${video.id}')">
      <img
        class="video-card-image"
        src="${video.thumbnail}"
        alt="${video.title}"
        loading="lazy"
      >
      ${badgesHtml}
      <div class="video-card-overlay"></div>
      <div class="video-card-content">
        <div class="video-card-title">${video.title}</div>
        <div class="video-card-meta">
          <span class="match" style="color: #46d369;">${video.match}</span>
          <span>${video.year}</span>
          ${video.duration ? `<span>${video.duration}</span>` : ''}
        </div>
        <div class="video-card-actions">
          <button class="btn-icon" onclick="event.stopPropagation(); playVideo('${video.id}')" aria-label="Play">
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
          </button>
          <button class="btn-icon" onclick="event.stopPropagation(); toggleMyList('${video.id}')" aria-label="Add to My List">
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/></svg>
          </button>
          <button class="btn-icon" onclick="event.stopPropagation(); openModalById('${video.id}')" aria-label="More Info">
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 8l-6 6 1.41 1.41L12 10.83l4.59 4.58L18 14z"/></svg>
          </button>
        </div>
      </div>
      ${progressBar}
    </div>
  `;
}

/**
 * Video playback
 */
function handleCardClick(videoId) {
    const video = findVideoById(videoId);
    if (video) {
        openModal(video);
    }
}

function playVideo(videoId) {
    const video = findVideoById(videoId);
    if (video) {
        if (video.video) {
            // Check if still converting
            if (video.conversionStatus === 'converting') {
                app.player.showConvertingMessage(video.title);
            } else {
                app.player.open(video);
            }
        } else {
            showDemoMessage();
        }
    }
}

function findVideoById(videoId) {
    if (videoData.featured.id === videoId) {
        return videoData.featured;
    }

    for (const category of videoData.categories) {
        const video = category.videos.find(v => v.id === videoId);
        if (video) return video;
    }

    return null;
}

/**
 * Modal
 */
function initModal() {
    const backdrop = document.querySelector('.modal-backdrop');
    if (!backdrop) return;

    backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) {
            closeModal();
        }
    });

    const closeBtn = backdrop.querySelector('.modal-close');
    if (closeBtn) {
        closeBtn.addEventListener('click', closeModal);
    }

    const playBtn = backdrop.querySelector('.modal-play-btn');
    if (playBtn) {
        playBtn.addEventListener('click', () => {
            if (app.currentVideo && app.currentVideo.video) {
                closeModal();
                app.player.open(app.currentVideo);
            } else {
                showDemoMessage();
            }
        });
    }
}

function openModal(video) {
    app.currentVideo = video;
    const backdrop = document.querySelector('.modal-backdrop');
    if (!backdrop) return;

    const heroImg = backdrop.querySelector('.modal-hero img');
    const title = backdrop.querySelector('.modal-hero-content .hero-title');
    const match = backdrop.querySelector('.modal-hero-content .hero-match');
    const year = backdrop.querySelector('.modal-hero-content .hero-year');
    const rating = backdrop.querySelector('.modal-hero-content .hero-rating');
    const duration = backdrop.querySelector('.modal-hero-content .hero-duration');
    const description = backdrop.querySelector('.modal-description');
    const genres = backdrop.querySelector('.modal-genres');

    if (heroImg) heroImg.src = video.backdrop || video.thumbnail;
    if (title) title.textContent = video.title;
    if (match) match.textContent = video.match || '95%';
    if (year) year.textContent = video.year || '2024';
    if (rating) rating.textContent = video.rating || 'HD';
    if (duration) duration.textContent = video.duration || '';
    if (description) description.textContent = video.description || `Enjoy ${video.title} on Matflix.`;
    if (genres && video.genres) genres.textContent = video.genres.join(', ');

    backdrop.classList.add('active');
    document.body.style.overflow = 'hidden';
}

function openModalById(videoId) {
    const video = findVideoById(videoId);
    if (video) {
        openModal(video);
    }
}

function closeModal() {
    const backdrop = document.querySelector('.modal-backdrop');
    if (backdrop) {
        backdrop.classList.remove('active');
        document.body.style.overflow = '';
    }
}

/**
 * Search
 */
function initSearch() {
    const searchBtn = document.querySelector('.search-btn');
    const searchBox = document.querySelector('.search-box');
    const searchInput = searchBox?.querySelector('input');

    if (searchBtn && searchBox) {
        searchBtn.addEventListener('click', () => {
            app.searchActive = !app.searchActive;
            searchBox.classList.toggle('active', app.searchActive);
            if (app.searchActive && searchInput) {
                searchInput.focus();
            }
        });
    }

    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            filterContent(e.target.value);
        });

        searchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                searchBox.classList.remove('active');
                searchInput.value = '';
                filterContent('');
                app.searchActive = false;
            }
        });
    }
}

function filterContent(query) {
    const normalizedQuery = query.toLowerCase().trim();
    const cards = document.querySelectorAll('.video-card');

    cards.forEach(card => {
        const title = card.querySelector('.video-card-title')?.textContent.toLowerCase() || '';
        const match = title.includes(normalizedQuery);
        card.style.display = match || !normalizedQuery ? '' : 'none';
    });
}

/**
 * My List (in-memory)
 */
const myList = new Set();

function toggleMyList(videoId) {
    if (myList.has(videoId)) {
        myList.delete(videoId);
        console.log(`Removed ${videoId} from My List`);
    } else {
        myList.add(videoId);
        console.log(`Added ${videoId} to My List`);
    }
}

/**
 * Message shown when no video source is available
 */
function showDemoMessage() {
    const message = document.createElement('div');
    message.className = 'demo-message';
    message.innerHTML = `
    <div class="demo-message-content">
      <h3>No Video File Found</h3>
      <p>To play videos on Matflix:</p>
      <ol>
        <li>Place your video files (.mp4, .webm, .mov) in the <code>/videos</code> folder</li>
        <li>Create a <code>videos/videos.json</code> file listing your filenames</li>
        <li>Serve the project with a local HTTP server</li>
      </ol>
      <p class="demo-hint">Example videos.json: <code>["movie1.mp4", "movie2.mp4"]</code></p>
      <button class="demo-btn" onclick="this.closest('.demo-message').remove()">Got it</button>
    </div>
  `;
    document.body.appendChild(message);
    message.addEventListener('click', (e) => {
        if (e.target === message) message.remove();
    });
}

// Initialize
initApp();
