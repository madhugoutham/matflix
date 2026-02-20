/**
 * Matflix - Carousel Component
 * Handles horizontal scrolling carousels for the Matflix interface
 */

class Carousel {
    constructor(container) {
        this.container = container;
        this.carousel = container.querySelector('.carousel');
        this.leftArrow = container.querySelector('.carousel-arrow.left');
        this.rightArrow = container.querySelector('.carousel-arrow.right');

        this.scrollAmount = 0;
        this.cardWidth = 250; // Default card width
        this.gap = 8; // Gap between cards
        this.visibleCards = 5;

        this.init();
    }

    init() {
        this.calculateDimensions();
        this.bindEvents();
        this.updateArrowVisibility();

        // Recalculate on resize
        window.addEventListener('resize', () => {
            this.calculateDimensions();
            this.updateArrowVisibility();
        });
    }

    calculateDimensions() {
        const card = this.carousel.querySelector('.video-card');
        if (card) {
            this.cardWidth = card.offsetWidth;
        }

        const containerWidth = this.container.offsetWidth;
        const padding = containerWidth * 0.04 * 2; // 4% padding on each side
        this.visibleCards = Math.floor((containerWidth - padding) / (this.cardWidth + this.gap));
        this.scrollAmount = (this.cardWidth + this.gap) * Math.max(1, this.visibleCards - 1);
    }

    bindEvents() {
        // Arrow clicks
        if (this.leftArrow) {
            this.leftArrow.addEventListener('click', () => this.scrollLeft());
        }

        if (this.rightArrow) {
            this.rightArrow.addEventListener('click', () => this.scrollRight());
        }

        // Scroll event for arrow visibility
        this.carousel.addEventListener('scroll', () => {
            this.updateArrowVisibility();
        });

        // Touch/swipe support
        this.initTouchSupport();
    }

    scrollLeft() {
        this.carousel.scrollBy({
            left: -this.scrollAmount,
            behavior: 'smooth'
        });
    }

    scrollRight() {
        this.carousel.scrollBy({
            left: this.scrollAmount,
            behavior: 'smooth'
        });
    }

    updateArrowVisibility() {
        const scrollLeft = this.carousel.scrollLeft;
        const maxScroll = this.carousel.scrollWidth - this.carousel.clientWidth;

        if (this.leftArrow) {
            this.leftArrow.style.display = scrollLeft > 10 ? 'flex' : 'none';
        }

        if (this.rightArrow) {
            this.rightArrow.style.display = scrollLeft < maxScroll - 10 ? 'flex' : 'none';
        }
    }

    initTouchSupport() {
        let touchStartX = 0;
        let touchEndX = 0;

        this.carousel.addEventListener('touchstart', (e) => {
            touchStartX = e.changedTouches[0].screenX;
        }, { passive: true });

        this.carousel.addEventListener('touchend', (e) => {
            touchEndX = e.changedTouches[0].screenX;
            this.handleSwipe(touchStartX, touchEndX);
        }, { passive: true });
    }

    handleSwipe(startX, endX) {
        const threshold = 50; // Minimum swipe distance
        const diff = startX - endX;

        if (Math.abs(diff) > threshold) {
            if (diff > 0) {
                // Swipe left - scroll right
                this.scrollRight();
            } else {
                // Swipe right - scroll left
                this.scrollLeft();
            }
        }
    }
}

/**
 * Initialize all carousels on the page
 */
function initCarousels() {
    const containers = document.querySelectorAll('.carousel-container');
    containers.forEach(container => {
        new Carousel(container);
    });
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { Carousel, initCarousels };
}
