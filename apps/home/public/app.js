// Which places people open from the home page, for analytics.
document.addEventListener('click', (e) => {
  const link = e.target.closest?.('a[data-place], a[data-enter]');
  if (!link || typeof gtag !== 'function') return;
  const place = link.dataset.place || new URL(link.href).pathname.split('/')[1];
  gtag('event', 'open_place', { place, from: link.dataset.place ? 'list' : 'gate', transport_type: 'beacon' });
});

// Waitlist
(() => {
  const form = document.querySelector('.wl-form');
  if (!form) return;
  const msg = document.querySelector('.wl-msg');
  const subjectInput = form.querySelector('input[name="subject"]');
  const email = form.querySelector('input[name="email"]');

  // "Get notified" on a coming subject jumps to the form, tagged with that subject.
  document.querySelectorAll('[data-notify]').forEach((btn) => {
    btn.addEventListener('click', () => {
      subjectInput.value = btn.dataset.notify;
      const name = btn.dataset.notify === 'pro' ? 'Pro' : btn.dataset.notify.charAt(0).toUpperCase() + btn.dataset.notify.slice(1);
      msg.textContent = `You'll hear when ${name} opens.`;
      msg.classList.remove('error');
      document.getElementById('waitlist').scrollIntoView({ behavior: 'smooth' });
      email.focus({ preventScroll: true });
    });
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    msg.classList.remove('error');
    msg.textContent = 'Joining…';
    try {
      const res = await fetch('/api/waitlist', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: email.value, subject: subjectInput.value }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not join the waitlist. Try again.');
      msg.textContent = "You're on the waitlist.";
      form.reset();
      subjectInput.value = 'any';
    } catch (err) {
      msg.classList.add('error');
      msg.textContent = err.message;
    } finally {
      button.disabled = false;
    }
  });
})();
