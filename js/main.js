(function () {
  'use strict';

  // Lightbox for work samples (links still open the image if JS is off)
  var dialog = document.getElementById('lightbox');
  if (dialog && typeof dialog.showModal === 'function') {
    var img = dialog.querySelector('img');
    var cap = dialog.querySelector('figcaption');
    var closeBtn = dialog.querySelector('.lightbox-close');
    var lastTrigger = null;

    document.querySelectorAll('[data-lightbox]').forEach(function (link) {
      link.addEventListener('click', function (e) {
        e.preventDefault();
        var thumb = link.querySelector('img');
        lastTrigger = link;
        img.src = link.getAttribute('href');
        img.alt = thumb ? thumb.alt : '';
        cap.textContent = link.getAttribute('data-caption') || '';
        dialog.showModal();
        document.documentElement.classList.add('no-scroll');
      });
    });

    var close = function () { dialog.close(); };
    closeBtn.addEventListener('click', close);
    dialog.addEventListener('click', function (e) {
      if (e.target === dialog) close();
    });
    dialog.addEventListener('close', function () {
      document.documentElement.classList.remove('no-scroll');
      if (lastTrigger) lastTrigger.focus();
    });
  }

  // Highlight the nav link for the section in view
  var links = Array.prototype.slice.call(document.querySelectorAll('.main-nav a'));
  if ('IntersectionObserver' in window && links.length) {
    var map = {};
    links.forEach(function (a) { map[a.getAttribute('href').slice(1)] = a; });
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var a = map[entry.target.id];
        if (!a) return;
        if (entry.isIntersecting) {
          links.forEach(function (l) { l.removeAttribute('aria-current'); });
          a.setAttribute('aria-current', 'true');
        } else {
          a.removeAttribute('aria-current');
        }
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(map).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) observer.observe(el);
    });
  }
})();
