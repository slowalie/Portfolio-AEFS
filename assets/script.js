// =============================================
// Theme Toggle (Dark / Light Mode)
// =============================================
const themeToggle = document.getElementById('theme-toggle');
const body = document.body;

function setTheme(dark) {
    if (dark) {
        body.classList.add('dark-mode');
        localStorage.setItem('theme', 'dark');
    } else {
        body.classList.remove('dark-mode');
        localStorage.setItem('theme', 'light');
    }
}

// Init theme from localStorage or system preference
function initTheme() {
    const saved = localStorage.getItem('theme');
    if (saved) {
        setTheme(saved === 'dark');
    } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        setTheme(true);
    }
}

themeToggle.addEventListener('click', function () {
    setTheme(!body.classList.contains('dark-mode'));
});

initTheme();

// =============================================
// Mobile Menu (Burger)
// =============================================
const burger = document.getElementById('burger');
const navLinks = document.getElementById('nav-links');

burger.addEventListener('click', function () {
    burger.classList.toggle('active');
    navLinks.classList.toggle('open');
});

// Close menu when clicking a link
navLinks.querySelectorAll('.nav-link').forEach(function (link) {
    link.addEventListener('click', function () {
        burger.classList.remove('active');
        navLinks.classList.remove('open');
    });
});

// =============================================
// Active Navigation Link (Intersection Observer)
// =============================================
const sections = document.querySelectorAll('section[id]');
const navLinksList = document.querySelectorAll('.nav-link');

const observerOptions = {
    root: null,
    rootMargin: '-40% 0px -60% 0px',
    threshold: 0
};

const observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
        if (entry.isIntersecting) {
            const id = entry.target.getAttribute('id');
            navLinksList.forEach(function (link) {
                link.classList.remove('active');
                if (link.getAttribute('href') === '#' + id) {
                    link.classList.add('active');
                }
            });
        }
    });
}, observerOptions);

sections.forEach(function (section) {
    observer.observe(section);
});

// =============================================
// Navbar background on scroll
// =============================================
window.addEventListener('scroll', function () {
    const navbar = document.getElementById('navbar');
    if (window.scrollY > 50) {
        navbar.style.boxShadow = 'var(--shadow-sm)';
    } else {
        navbar.style.boxShadow = 'none';
    }
});

// =============================================
// Contact Form Handler
// =============================================
const contactForm = document.getElementById('contact-form');

contactForm.addEventListener('submit', function (e) {
    e.preventDefault();

    const name = document.getElementById('name').value;
    const email = document.getElementById('email').value;
    const subject = document.getElementById('subject').value;
    const message = document.getElementById('message').value;

    // Open mailto with form data
    const mailtoLink = 'mailto:acachaelie@gmail.com'
        + '?subject=' + encodeURIComponent(subject + ' - de ' + name)
        + '&body=' + encodeURIComponent(
            'Nom: ' + name + '\n'
            + 'Email: ' + email + '\n\n'
            + message
        );

    window.location.href = mailtoLink;
});

// L'animation du nom (effet décodage) est dans animations.js
