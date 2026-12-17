// 보기 설정: 글자 크기와 고대비를 기억해 모든 쪽에 적용
(function () {
  var root = document.documentElement;
  var size = localStorage.getItem('olle-site-size') || 'base';
  var contrast = localStorage.getItem('olle-site-contrast') || 'normal';
  function apply() {
    if (size === 'lg') root.setAttribute('data-size', 'lg'); else root.removeAttribute('data-size');
    if (contrast === 'high') root.setAttribute('data-contrast', 'high'); else root.removeAttribute('data-contrast');
    var s = document.getElementById('btn-size');
    var c = document.getElementById('btn-contrast');
    if (s) { s.setAttribute('aria-pressed', size === 'lg'); s.textContent = size === 'lg' ? '글자 보통으로' : '글자 크게'; }
    if (c) { c.setAttribute('aria-pressed', contrast === 'high'); c.textContent = contrast === 'high' ? '고대비 끄기' : '고대비 켜기'; }
  }
  apply();
  document.addEventListener('DOMContentLoaded', function () {
    apply();
    document.getElementById('btn-size').addEventListener('click', function () {
      size = size === 'lg' ? 'base' : 'lg';
      localStorage.setItem('olle-site-size', size); apply();
    });
    document.getElementById('btn-contrast').addEventListener('click', function () {
      contrast = contrast === 'high' ? 'normal' : 'high';
      localStorage.setItem('olle-site-contrast', contrast); apply();
    });
  });
})();
