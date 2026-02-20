/**
 * Matflix - Custom Video Player
 * Full-featured video player with Matflix-style controls
 */

class VideoPlayer {
    constructor() {
        this.container = document.getElementById('player-container');
        this.video = document.getElementById('player-video');
        this.overlay = document.querySelector('.player-overlay');

        // Control elements
        this.playPauseBtn = document.getElementById('play-pause-btn');
        this.centerPlayBtn = document.querySelector('.player-center-btn');
        this.muteBtn = document.getElementById('mute-btn');
        this.fullscreenBtn = document.getElementById('fullscreen-btn');
        this.backBtn = document.querySelector('.player-back');

        // Progress elements
        this.progressBar = document.querySelector('.player-progress');
        this.progressFill = document.querySelector('.player-progress-fill');
        this.progressHandle = document.querySelector('.player-progress-handle');
        this.progressTooltip = document.querySelector('.player-progress-tooltip');
        this.bufferBar = document.querySelector('.player-progress-buffer');

        // Volume elements
        this.volumeSlider = document.querySelector('.volume-slider');
        this.volumeFill = document.querySelector('.volume-slider-fill');

        // Time display
        this.currentTimeEl = document.querySelector('.player-time.current');
        this.durationEl = document.querySelector('.player-time.duration');

        // Skip buttons
        this.skipBackBtn = document.getElementById('skip-back-btn');
        this.skipForwardBtn = document.getElementById('skip-forward-btn');
        this.skipIntroBtn = document.querySelector('.skip-intro-btn');

        // Title
        this.titleEl = document.querySelector('.player-title');

        // Speed control
        this.speedLabel = document.querySelector('.speed-label');
        this.speedOptions = document.querySelectorAll('.speed-option');

        // Quality selector
        this.qualitySelector = document.querySelector('.quality-selector');
        this.qualityLabel = document.querySelector('.quality-current');
        this.qualityOptions = document.querySelector('.quality-options');

        // State
        this.isPlaying = false;
        this.isMuted = false;
        this.isFullscreen = false;
        this.currentVolume = 1;
        this.controlsTimeout = null;
        this.hideControlsDelay = 3000;
        this.currentVideoData = null;
        this.currentQuality = null;

        this.init();
    }

    init() {
        this.bindEvents();
        this.bindKeyboardShortcuts();
    }

    bindEvents() {
        // Video events
        this.video.addEventListener('loadedmetadata', () => this.onLoadedMetadata());
        this.video.addEventListener('timeupdate', () => this.onTimeUpdate());
        this.video.addEventListener('progress', () => this.onProgress());
        this.video.addEventListener('play', () => this.onPlay());
        this.video.addEventListener('pause', () => this.onPause());
        this.video.addEventListener('ended', () => this.onEnded());
        this.video.addEventListener('waiting', () => this.onWaiting());
        this.video.addEventListener('canplay', () => this.onCanPlay());

        // Click to play/pause
        this.video.addEventListener('click', () => this.togglePlay());
        if (this.centerPlayBtn) {
            this.centerPlayBtn.addEventListener('click', () => this.togglePlay());
        }

        // Control buttons
        if (this.playPauseBtn) {
            this.playPauseBtn.addEventListener('click', () => this.togglePlay());
        }

        if (this.muteBtn) {
            this.muteBtn.addEventListener('click', () => this.toggleMute());
        }

        if (this.fullscreenBtn) {
            this.fullscreenBtn.addEventListener('click', () => this.toggleFullscreen());
        }

        if (this.backBtn) {
            this.backBtn.addEventListener('click', () => this.close());
        }

        // Skip buttons
        if (this.skipBackBtn) {
            this.skipBackBtn.addEventListener('click', () => this.skip(-10));
        }

        if (this.skipForwardBtn) {
            this.skipForwardBtn.addEventListener('click', () => this.skip(10));
        }

        if (this.skipIntroBtn) {
            this.skipIntroBtn.addEventListener('click', () => this.skipIntro());
        }

        // Progress bar
        if (this.progressBar) {
            this.progressBar.addEventListener('click', (e) => this.seek(e));
            this.progressBar.addEventListener('mousemove', (e) => this.showProgressTooltip(e));
            this.progressBar.addEventListener('mouseleave', () => this.hideProgressTooltip());
        }

        // Volume slider
        if (this.volumeSlider) {
            this.volumeSlider.addEventListener('click', (e) => this.setVolume(e));
        }

        // Speed options
        this.speedOptions.forEach(option => {
            option.addEventListener('click', () => {
                const speed = parseFloat(option.dataset.speed);
                this.setPlaybackSpeed(speed);
            });
        });

        // Mouse movement for controls visibility
        this.container.addEventListener('mousemove', () => this.showControls());
        this.container.addEventListener('mouseleave', () => this.scheduleHideControls());

        // Fullscreen change
        document.addEventListener('fullscreenchange', () => this.onFullscreenChange());
        document.addEventListener('webkitfullscreenchange', () => this.onFullscreenChange());
    }

    bindKeyboardShortcuts() {
        document.addEventListener('keydown', (e) => {
            // Only handle when player is active
            if (!this.container.classList.contains('active')) return;

            switch (e.key) {
                case ' ':
                case 'k':
                    e.preventDefault();
                    this.togglePlay();
                    break;
                case 'f':
                    e.preventDefault();
                    this.toggleFullscreen();
                    break;
                case 'm':
                    e.preventDefault();
                    this.toggleMute();
                    break;
                case 'ArrowLeft':
                    e.preventDefault();
                    this.skip(-10);
                    break;
                case 'ArrowRight':
                    e.preventDefault();
                    this.skip(10);
                    break;
                case 'ArrowUp':
                    e.preventDefault();
                    this.changeVolume(0.1);
                    break;
                case 'ArrowDown':
                    e.preventDefault();
                    this.changeVolume(-0.1);
                    break;
                case 'Escape':
                    e.preventDefault();
                    if (this.isFullscreen) {
                        this.exitFullscreen();
                    } else {
                        this.close();
                    }
                    break;
                case '0':
                case '1':
                case '2':
                case '3':
                case '4':
                case '5':
                case '6':
                case '7':
                case '8':
                case '9':
                    e.preventDefault();
                    const percent = parseInt(e.key) * 10;
                    this.seekToPercent(percent);
                    break;
            }
        });
    }

    // Open player with video data
    open(videoData) {
        this.currentVideoData = videoData;

        // Check if the video is still being converted
        if (videoData.conversionStatus === 'converting') {
            this.showConvertingMessage(videoData.title);
            return;
        }

        // Set video source
        if (videoData.video) {
            this.video.src = videoData.video;

            // Handle video load errors (e.g., format not supported)
            this.video.onerror = () => {
                console.warn('Video playback error. The file may still be converting or the format is not supported.');
                this.close();
                this.showConvertingMessage(videoData.title);
            };
        } else {
            console.log('No video source provided.');
            this.video.src = '';
        }

        // Set title
        if (this.titleEl) {
            this.titleEl.textContent = videoData.title || 'Untitled';
        }

        // Set up quality selector
        this.currentQuality = videoData.currentQuality || null;
        this.populateQualityMenu(videoData);

        // Show player
        this.container.classList.add('active');
        document.body.style.overflow = 'hidden';

        // Auto-play
        this.play();
    }

    // Quality selector
    populateQualityMenu(videoData) {
        if (!this.qualityOptions || !this.qualityLabel) return;

        const qualities = videoData.qualities;
        if (!qualities || Object.keys(qualities).length === 0) {
            // No quality info available - hide selector
            if (this.qualitySelector) this.qualitySelector.style.display = 'none';
            return;
        }

        if (this.qualitySelector) this.qualitySelector.style.display = '';

        // Update current quality label
        this.updateQualityLabel();

        // Build quality options (highest first)
        const qualityOrder = ['4K', '1080p', '720p', '480p'];
        const availableQualities = qualityOrder.filter(q => qualities[q]);

        this.qualityOptions.innerHTML = '';

        availableQualities.forEach(q => {
            const qData = qualities[q];
            const isActive = q === this.currentQuality;
            const isReady = qData.status === 'ready';
            const isConverting = qData.status === 'converting';

            const option = document.createElement('div');
            option.className = `quality-option${isActive ? ' active' : ''}${!isReady && !isConverting ? ' disabled' : ''}`;
            option.dataset.quality = q;

            // Build label with badges
            let badges = '';
            if (q === videoData.sourceQuality) {
                badges += '<span class="quality-badge source">SOURCE</span>';
            }
            if (videoData.isHDR && (q === videoData.sourceQuality || q === '4K')) {
                badges += '<span class="quality-badge hdr">HDR</span>';
            }
            if (videoData.audioChannels >= 6 && (q === videoData.sourceQuality || q === '1080p' || q === '4K')) {
                badges += '<span class="quality-badge surround">5.1</span>';
            }

            let statusText = '';
            if (isConverting) {
                statusText = '<span class="quality-option-status converting">Converting...</span>';
            } else if (!isReady) {
                statusText = '<span class="quality-option-status">Pending</span>';
            }

            option.innerHTML = `
                <span class="quality-option-label">${q} ${badges}</span>
                ${statusText}
            `;

            if (isReady) {
                option.addEventListener('click', () => this.changeQuality(q));
            } else if (isConverting) {
                option.addEventListener('click', () => this.showConvertingQualityMessage(q));
            }

            this.qualityOptions.appendChild(option);
        });
    }

    updateQualityLabel() {
        if (!this.qualityLabel) return;
        const q = this.currentQuality;
        if (!q) {
            this.qualityLabel.textContent = 'HD';
            return;
        }
        // Short display label
        const labels = { '4K': '4K', '1080p': 'FHD', '720p': 'HD', '480p': 'SD' };
        this.qualityLabel.textContent = labels[q] || q;
    }

    changeQuality(quality) {
        if (quality === this.currentQuality) return;
        if (!this.currentVideoData || !this.currentVideoData.qualities) return;

        const qData = this.currentVideoData.qualities[quality];
        if (!qData || qData.status !== 'ready') return;

        // Save current playback position and state
        const currentTime = this.video.currentTime;
        const wasPlaying = this.isPlaying;

        // Build the new source URL
        let newSrc = '';
        if (qData.file) {
            // Direct file path
            newSrc = `videos/${qData.file}`;
        } else if (this.currentVideoData.originalFile) {
            // Use quality API
            newSrc = `/api/quality/${encodeURIComponent(this.currentVideoData.originalFile)}/${quality}`;
        }

        if (!newSrc) return;

        console.log(`🎬 Switching quality: ${this.currentQuality} → ${quality}`);
        this.currentQuality = quality;
        this.currentVideoData.currentQuality = quality;

        // Update video source
        this.container.classList.add('loading');
        this.video.src = newSrc;

        this.video.addEventListener('loadedmetadata', () => {
            this.video.currentTime = currentTime;
            if (wasPlaying) this.play();
            this.container.classList.remove('loading');
        }, { once: true });

        // Update UI
        this.updateQualityLabel();
        this.populateQualityMenu(this.currentVideoData);
    }

    showConvertingQualityMessage(quality) {
        const toast = document.createElement('div');
        toast.className = 'quality-toast';
        toast.textContent = `${quality} is still being converted. Please try again later.`;
        this.container.appendChild(toast);
        setTimeout(() => toast.remove(), 3000);
    }

    showConvertingMessage(title) {
        const message = document.createElement('div');
        message.className = 'demo-message';
        message.innerHTML = `
        <div class="demo-message-content">
          <div class="demo-icon">🔄</div>
          <h3>Converting Video</h3>
          <p class="demo-title">${title}</p>
          <p class="demo-subtitle">
            This video is being converted to a browser-playable format.<br>
            This may take several minutes for large files.<br>
            Check the server terminal for progress.
          </p>
          <div class="demo-actions">
            <button class="demo-btn" onclick="this.closest('.demo-message').remove(); location.reload();">Refresh & Retry</button>
            <button class="demo-btn secondary" onclick="this.closest('.demo-message').remove();">Close</button>
          </div>
        </div>
        `;
        document.body.appendChild(message);
        message.addEventListener('click', (e) => {
            if (e.target === message) message.remove();
        });
    }

    close() {
        this.pause();
        this.container.classList.remove('active');
        document.body.style.overflow = '';

        // Exit fullscreen if active
        if (this.isFullscreen) {
            this.exitFullscreen();
        }

        // Reset video
        this.video.currentTime = 0;
        this.video.src = '';
    }

    // Playback controls
    togglePlay() {
        if (this.isPlaying) {
            this.pause();
        } else {
            this.play();
        }
    }

    play() {
        const playPromise = this.video.play();
        if (playPromise) {
            playPromise.catch(error => {
                console.log('Playback prevented:', error);
            });
        }
    }

    pause() {
        this.video.pause();
    }

    onPlay() {
        this.isPlaying = true;
        this.container.classList.remove('paused');
        this.updatePlayPauseIcon();
        this.scheduleHideControls();
    }

    onPause() {
        this.isPlaying = false;
        this.container.classList.add('paused');
        this.updatePlayPauseIcon();
        this.showControls();
    }

    updatePlayPauseIcon() {
        if (!this.playPauseBtn) return;

        const icon = this.isPlaying
            ? `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>`
            : `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>`;

        this.playPauseBtn.innerHTML = icon;
    }

    // Progress & Time
    onLoadedMetadata() {
        this.updateDuration();
    }

    onTimeUpdate() {
        this.updateProgress();
        this.updateCurrentTime();
        this.checkSkipIntro();
    }

    onProgress() {
        this.updateBuffer();
    }

    updateProgress() {
        const progress = (this.video.currentTime / this.video.duration) * 100;
        if (this.progressFill) {
            this.progressFill.style.width = `${progress}%`;
        }
        if (this.progressHandle) {
            this.progressHandle.style.left = `${progress}%`;
        }
    }

    updateBuffer() {
        if (!this.bufferBar || !this.video.buffered.length) return;

        const buffered = this.video.buffered.end(this.video.buffered.length - 1);
        const percent = (buffered / this.video.duration) * 100;
        this.bufferBar.style.width = `${percent}%`;
    }

    updateCurrentTime() {
        if (this.currentTimeEl) {
            this.currentTimeEl.textContent = this.formatTime(this.video.currentTime);
        }
    }

    updateDuration() {
        if (this.durationEl) {
            this.durationEl.textContent = this.formatTime(this.video.duration);
        }
    }

    formatTime(seconds) {
        if (isNaN(seconds)) return '0:00';

        const hours = Math.floor(seconds / 3600);
        const mins = Math.floor((seconds % 3600) / 60);
        const secs = Math.floor(seconds % 60);

        if (hours > 0) {
            return `${hours}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
        }
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    }

    seek(e) {
        const rect = this.progressBar.getBoundingClientRect();
        const percent = (e.clientX - rect.left) / rect.width;
        this.video.currentTime = percent * this.video.duration;
    }

    seekToPercent(percent) {
        this.video.currentTime = (percent / 100) * this.video.duration;
    }

    skip(seconds) {
        this.video.currentTime = Math.max(0, Math.min(
            this.video.duration,
            this.video.currentTime + seconds
        ));
    }

    showProgressTooltip(e) {
        if (!this.progressTooltip) return;

        const rect = this.progressBar.getBoundingClientRect();
        const percent = (e.clientX - rect.left) / rect.width;
        const time = percent * this.video.duration;

        this.progressTooltip.textContent = this.formatTime(time);
        this.progressTooltip.style.left = `${(e.clientX - rect.left)}px`;
        this.progressTooltip.style.opacity = '1';
    }

    hideProgressTooltip() {
        if (this.progressTooltip) {
            this.progressTooltip.style.opacity = '0';
        }
    }

    // Skip Intro
    checkSkipIntro() {
        if (!this.skipIntroBtn) return;

        // Show skip intro between 5s and 30s (configurable)
        const showStart = 5;
        const showEnd = 30;
        const currentTime = this.video.currentTime;

        if (currentTime >= showStart && currentTime <= showEnd) {
            this.skipIntroBtn.classList.add('visible');
        } else {
            this.skipIntroBtn.classList.remove('visible');
        }
    }

    skipIntro() {
        // Skip to 30 seconds (configurable intro length)
        this.video.currentTime = 30;
        this.skipIntroBtn.classList.remove('visible');
    }

    // Volume
    toggleMute() {
        this.isMuted = !this.isMuted;
        this.video.muted = this.isMuted;
        this.updateMuteIcon();
        this.updateVolumeUI();
    }

    setVolume(e) {
        const rect = this.volumeSlider.getBoundingClientRect();
        const percent = (e.clientX - rect.left) / rect.width;
        this.currentVolume = Math.max(0, Math.min(1, percent));
        this.video.volume = this.currentVolume;
        this.isMuted = this.currentVolume === 0;
        this.video.muted = this.isMuted;
        this.updateMuteIcon();
        this.updateVolumeUI();
    }

    changeVolume(delta) {
        this.currentVolume = Math.max(0, Math.min(1, this.currentVolume + delta));
        this.video.volume = this.currentVolume;
        this.isMuted = this.currentVolume === 0;
        this.video.muted = this.isMuted;
        this.updateMuteIcon();
        this.updateVolumeUI();
    }

    updateVolumeUI() {
        if (this.volumeFill) {
            const volume = this.isMuted ? 0 : this.currentVolume;
            this.volumeFill.style.width = `${volume * 100}%`;
        }
    }

    updateMuteIcon() {
        if (!this.muteBtn) return;

        let icon;
        if (this.isMuted || this.currentVolume === 0) {
            icon = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/></svg>`;
        } else if (this.currentVolume < 0.5) {
            icon = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M18.5 12c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM5 9v6h4l5 5V4L9 9H5z"/></svg>`;
        } else {
            icon = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>`;
        }

        this.muteBtn.innerHTML = icon;
    }

    // Fullscreen
    toggleFullscreen() {
        if (this.isFullscreen) {
            this.exitFullscreen();
        } else {
            this.enterFullscreen();
        }
    }

    enterFullscreen() {
        if (this.container.requestFullscreen) {
            this.container.requestFullscreen();
        } else if (this.container.webkitRequestFullscreen) {
            this.container.webkitRequestFullscreen();
        }
    }

    exitFullscreen() {
        if (document.exitFullscreen) {
            document.exitFullscreen();
        } else if (document.webkitExitFullscreen) {
            document.webkitExitFullscreen();
        }
    }

    onFullscreenChange() {
        this.isFullscreen = !!(document.fullscreenElement || document.webkitFullscreenElement);
        this.updateFullscreenIcon();
    }

    updateFullscreenIcon() {
        if (!this.fullscreenBtn) return;

        const icon = this.isFullscreen
            ? `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z"/></svg>`
            : `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/></svg>`;

        this.fullscreenBtn.innerHTML = icon;
    }

    // Playback Speed
    setPlaybackSpeed(speed) {
        this.video.playbackRate = speed;

        if (this.speedLabel) {
            this.speedLabel.textContent = speed === 1 ? '1x' : `${speed}x`;
        }

        // Update active state
        this.speedOptions.forEach(option => {
            const optionSpeed = parseFloat(option.dataset.speed);
            option.classList.toggle('active', optionSpeed === speed);
        });
    }

    // Controls visibility
    showControls() {
        this.container.classList.remove('hide-controls');
        this.scheduleHideControls();
    }

    scheduleHideControls() {
        if (this.controlsTimeout) {
            clearTimeout(this.controlsTimeout);
        }

        if (this.isPlaying) {
            this.controlsTimeout = setTimeout(() => {
                this.container.classList.add('hide-controls');
            }, this.hideControlsDelay);
        }
    }

    // Loading states
    onWaiting() {
        this.container.classList.add('loading');
    }

    onCanPlay() {
        this.container.classList.remove('loading');
    }

    // Video ended
    onEnded() {
        this.container.classList.add('paused');
        this.showControls();
    }
}

// Initialize player
let player;

function initPlayer() {
    player = new VideoPlayer();
    return player;
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { VideoPlayer, initPlayer };
}
