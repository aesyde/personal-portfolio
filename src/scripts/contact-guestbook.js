const GUESTBOOK_STORAGE_KEY = 'alvarez_studio_guestbook_v1';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function copyTextFallback(value) {
  const helper = document.createElement('textarea');
  helper.value = value;
  helper.setAttribute('readonly', '');
  helper.style.position = 'fixed';
  helper.style.top = '-9999px';
  helper.style.left = '-9999px';
  document.body.appendChild(helper);
  helper.select();
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  }
  document.body.removeChild(helper);
  return copied;
}

async function writeClipboard(value) {
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      return copyTextFallback(value);
    }
  }
  return copyTextFallback(value);
}

function normalizeNoteRecord(raw) {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const author = typeof raw.author === 'string' ? raw.author.trim() : '';
  const message = typeof raw.message === 'string' ? raw.message.trim() : '';
  if (!author || !message) {
    return null;
  }
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : `note-${Date.now()}`,
    author: author.slice(0, 60),
    message: message.slice(0, 240),
    createdAt: typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : new Date().toISOString().slice(0, 10),
    isSample: Boolean(raw.isSample)
  };
}

/**
 * Initializes contact form validation, clipboard email copy, social channel cards,
 * and the localStorage-backed Studio Guestbook.
 *
 * @param {object} options
 * @param {object} options.config
 * @param {object} [options.soundEngine]
 */
export function initContactAndGuestbook({ config, soundEngine }) {
  if (!config) {
    return;
  }

  const contactEmail = config.contact?.email || 'theo@alvarezstudio.example';
  const responseNote = config.contact?.responseNote || 'Replies within two studio days.';
  const socials = Array.isArray(config.socials) ? config.socials : [];
  const seedNotes = Array.isArray(config.contact?.guestbookSeedNotes)
    ? config.contact.guestbookSeedNotes.map((n) => normalizeNoteRecord({ ...n, isSample: true })).filter(Boolean)
    : [];

  // --------------------------------------------------------------------------
  // 1. Contact Social Channels
  // --------------------------------------------------------------------------
  const socialsGrid = document.getElementById('contact-socials');
  if (socialsGrid) {
    socialsGrid.textContent = '';
    socials.forEach((social) => {
      const link = document.createElement('a');
      link.className = 'social-card-link';
      link.href = social.href;
      if (typeof social.href === 'string' && /^https?:\/\//i.test(social.href)) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }

      const labelSpan = document.createElement('span');
      labelSpan.className = 'social-card-label';
      labelSpan.textContent = social.label;

      const handleSpan = document.createElement('span');
      handleSpan.className = 'social-card-handle';
      handleSpan.textContent = social.handle;

      link.append(labelSpan, handleSpan);
      socialsGrid.appendChild(link);
    });
  }

  // --------------------------------------------------------------------------
  // 2. Contact Form Validation & Honest Demo Submission
  // --------------------------------------------------------------------------
  const contactForm = document.getElementById('contact-form');
  const nameInput = document.getElementById('contact-name');
  const emailInput = document.getElementById('contact-email');
  const messageInput = document.getElementById('contact-message');
  const nameErrorEl = document.getElementById('error-name');
  const emailErrorEl = document.getElementById('error-email');
  const messageErrorEl = document.getElementById('error-message');
  const submitBtn = document.getElementById('contact-submit');
  const copyEmailBtn = document.getElementById('copy-email-btn');
  const statusEl = document.getElementById('contact-status');

  function setFieldError(inputEl, errorEl, message) {
    if (!inputEl || !errorEl) {
      return;
    }
    if (message) {
      inputEl.setAttribute('aria-invalid', 'true');
      inputEl.setAttribute('aria-describedby', errorEl.id);
      errorEl.textContent = message;
      errorEl.hidden = false;
    } else {
      inputEl.removeAttribute('aria-invalid');
      inputEl.removeAttribute('aria-describedby');
      errorEl.textContent = '';
      errorEl.hidden = true;
    }
  }

  function validateName() {
    const val = (nameInput?.value || '').trim();
    if (val.length < 2) {
      setFieldError(nameInput, nameErrorEl, 'Please enter at least 2 characters for your name.');
      return false;
    }
    setFieldError(nameInput, nameErrorEl, '');
    return true;
  }

  function validateEmail() {
    const val = (emailInput?.value || '').trim();
    if (!EMAIL_PATTERN.test(val)) {
      setFieldError(emailInput, emailErrorEl, 'Please enter a valid email address (for example, name@domain.com).');
      return false;
    }
    setFieldError(emailInput, emailErrorEl, '');
    return true;
  }

  function validateMessage() {
    const val = (messageInput?.value || '').trim();
    if (val.length < 10) {
      setFieldError(messageInput, messageErrorEl, 'Please enter at least 10 characters describing your inquiry.');
      return false;
    }
    setFieldError(messageInput, messageErrorEl, '');
    return true;
  }

  if (nameInput) {
    nameInput.addEventListener('input', () => {
      if (nameInput.getAttribute('aria-invalid') === 'true') {
        validateName();
      }
    });
  }
  if (emailInput) {
    emailInput.addEventListener('input', () => {
      if (emailInput.getAttribute('aria-invalid') === 'true') {
        validateEmail();
      }
    });
  }
  if (messageInput) {
    messageInput.addEventListener('input', () => {
      if (messageInput.getAttribute('aria-invalid') === 'true') {
        validateMessage();
      }
    });
  }

  let submitTimerId = null;

  if (contactForm) {
    contactForm.addEventListener('submit', (event) => {
      event.preventDefault();

      const okName = validateName();
      const okEmail = validateEmail();
      const okMessage = validateMessage();

      if (!okName || !okEmail || !okMessage) {
        if (!okName && nameInput) nameInput.focus();
        else if (!okEmail && emailInput) emailInput.focus();
        else if (!okMessage && messageInput) messageInput.focus();
        return;
      }

      const senderName = (nameInput?.value || '').trim();
      const senderEmail = (emailInput?.value || '').trim();
      const senderBody = (messageInput?.value || '').trim();

      if (submitTimerId) {
        window.clearTimeout(submitTimerId);
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Sending...';
      }
      if (statusEl) {
        statusEl.classList.remove('is-success');
        statusEl.textContent = 'Sending... Preparing your studio inquiry.';
      }

      submitTimerId = window.setTimeout(() => {
        submitTimerId = null;
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Send Studio Message';
        }
        contactForm.reset();
        setFieldError(nameInput, nameErrorEl, '');
        setFieldError(emailInput, emailErrorEl, '');
        setFieldError(messageInput, messageErrorEl, '');

        if (statusEl) {
          statusEl.textContent = '';
          statusEl.classList.add('is-success');

          const heading = document.createElement('p');
          heading.style.fontWeight = '800';
          heading.textContent = `Message prepared for ${senderName}.`;

          const note = document.createElement('p');
          note.textContent = `Static demo preview: no backend server is attached. ${responseNote} `;

          const mailtoLink = document.createElement('a');
          const subject = encodeURIComponent(`Studio Inquiry from ${senderName}`);
          const body = encodeURIComponent(`From: ${senderName} (${senderEmail})\n\n${senderBody}`);
          mailtoLink.href = `mailto:${contactEmail}?subject=${subject}&body=${body}`;
          mailtoLink.textContent = 'Open in Email Client';
          mailtoLink.style.fontWeight = '800';

          note.appendChild(mailtoLink);
          statusEl.append(heading, note);
        }

        soundEngine?.playSuccess?.();
      }, 320);
    });
  }

  // Copy Email Utility
  let copyResetTimerId = null;
  if (copyEmailBtn) {
    const defaultLabel = copyEmailBtn.textContent || 'Copy Email Address';
    copyEmailBtn.addEventListener('click', async () => {
      const copied = await writeClipboard(contactEmail);
      if (copyResetTimerId) {
        window.clearTimeout(copyResetTimerId);
      }
      if (copied) {
        copyEmailBtn.textContent = 'Copied!';
        if (statusEl) {
          statusEl.textContent = '';
          statusEl.classList.add('is-success');
          const msg = document.createElement('p');
          msg.textContent = `Copied ${contactEmail} to clipboard.`;
          statusEl.appendChild(msg);
        }
        soundEngine?.playSuccess?.();
      } else {
        copyEmailBtn.textContent = 'Copy Failed';
        if (statusEl) {
          statusEl.textContent = '';
          statusEl.classList.remove('is-success');
          const msg = document.createElement('p');
          msg.textContent = `Could not copy automatically. Email: ${contactEmail}`;
          statusEl.appendChild(msg);
        }
      }
      copyResetTimerId = window.setTimeout(() => {
        copyEmailBtn.textContent = defaultLabel;
        copyResetTimerId = null;
      }, 2200);
    });
  }

  // --------------------------------------------------------------------------
  // 3. Studio Guestbook (localStorage with safe recovery & textContent only)
  // --------------------------------------------------------------------------
  const guestbookForm = document.getElementById('guestbook-form');
  const gbAuthorInput = document.getElementById('guestbook-author');
  const gbNoteInput = document.getElementById('guestbook-note');
  const gbErrorEl = document.getElementById('guestbook-error');
  const gbStateEl = document.getElementById('guestbook-state');
  const gbListEl = document.getElementById('guestbook-list');

  let notes = [];
  let hasStorageError = false;

  function setGuestbookState(stateName, message, { allowRecoveryReset = false } = {}) {
    if (!gbStateEl) {
      return;
    }
    gbStateEl.textContent = '';
    gbStateEl.dataset.state = stateName;
    gbStateEl.classList.toggle('is-error', stateName === 'error');

    const textSpan = document.createElement('span');
    textSpan.textContent = message;
    gbStateEl.appendChild(textSpan);

    if (allowRecoveryReset) {
      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'guestbook-delete-btn';
      resetBtn.style.marginLeft = '0.65rem';
      resetBtn.textContent = 'Restore Sample Notes';
      resetBtn.addEventListener('click', () => {
        notes = seedNotes.map((n) => ({ ...n }));
        hasStorageError = false;
        saveGuestbookNotes(notes);
        renderGuestbook();
        soundEngine?.playClick?.();
      });
      gbStateEl.appendChild(resetBtn);
    }
  }

  function saveGuestbookNotes(nextNotes) {
    try {
      window.localStorage.setItem(GUESTBOOK_STORAGE_KEY, JSON.stringify(nextNotes));
      return true;
    } catch {
      setGuestbookState('error', 'Could not save to local browser storage. Changes apply for this session only.');
      return false;
    }
  }

  function loadGuestbookNotes() {
    setGuestbookState('loading', 'Loading local guestbook notes...');
    try {
      const raw = window.localStorage.getItem(GUESTBOOK_STORAGE_KEY);
      if (raw === null) {
        notes = seedNotes.map((n) => ({ ...n }));
        saveGuestbookNotes(notes);
        hasStorageError = false;
        return;
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        throw new Error('Stored guestbook data is not an array');
      }
      notes = parsed.map(normalizeNoteRecord).filter(Boolean).slice(0, 50);
      hasStorageError = false;
    } catch {
      hasStorageError = true;
      notes = seedNotes.map((n) => ({ ...n }));
    }
  }

  function renderGuestbook() {
    if (!gbListEl) {
      return;
    }
    gbListEl.textContent = '';

    if (hasStorageError) {
      setGuestbookState(
        'error',
        'Saved guestbook data was corrupted and recovered using starter sample notes.',
        { allowRecoveryReset: true }
      );
    } else if (notes.length === 0) {
      setGuestbookState('empty', 'No guestbook notes saved yet. Add the first visitor note above.');
    } else {
      const visitorCount = notes.filter((n) => !n.isSample).length;
      const sampleCount = notes.filter((n) => n.isSample).length;
      setGuestbookState(
        'ready',
        `${notes.length} ${notes.length === 1 ? 'note' : 'notes'} shown (${visitorCount} local visitor, ${sampleCount} sample).`
      );
    }

    notes.forEach((entry) => {
      const li = document.createElement('li');
      li.className = 'guestbook-entry';
      li.dataset.noteId = entry.id;

      const head = document.createElement('div');
      head.className = 'guestbook-entry-head';

      const authorEl = document.createElement('strong');
      authorEl.className = 'guestbook-author';
      authorEl.textContent = entry.author;

      const metaEl = document.createElement('div');
      metaEl.className = 'guestbook-meta';

      if (entry.isSample) {
        const badgeEl = document.createElement('span');
        badgeEl.className = 'guestbook-badge';
        badgeEl.textContent = 'Sample Note';
        metaEl.appendChild(badgeEl);
      }

      const dateEl = document.createElement('time');
      dateEl.className = 'guestbook-date';
      dateEl.dateTime = entry.createdAt;
      dateEl.textContent = entry.createdAt;
      metaEl.appendChild(dateEl);

      head.append(authorEl, metaEl);

      const msgEl = document.createElement('p');
      msgEl.className = 'guestbook-message';
      msgEl.textContent = entry.message;

      li.append(head, msgEl);

      if (!entry.isSample) {
        const actionsEl = document.createElement('div');
        actionsEl.className = 'guestbook-entry-actions';

        const deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.className = 'guestbook-delete-btn';
        deleteBtn.setAttribute('aria-label', `Delete guestbook note from ${entry.author}`);
        deleteBtn.textContent = 'Delete';
        deleteBtn.addEventListener('click', () => {
          notes = notes.filter((item) => item.id !== entry.id);
          hasStorageError = false;
          saveGuestbookNotes(notes);
          renderGuestbook();
          soundEngine?.playClick?.();
        });

        actionsEl.appendChild(deleteBtn);
        li.appendChild(actionsEl);
      }

      gbListEl.appendChild(li);
    });
  }

  function clearGuestbookErrors() {
    if (gbAuthorInput) {
      gbAuthorInput.removeAttribute('aria-invalid');
      gbAuthorInput.removeAttribute('aria-describedby');
    }
    if (gbNoteInput) {
      gbNoteInput.removeAttribute('aria-invalid');
      gbNoteInput.removeAttribute('aria-describedby');
    }
    if (gbErrorEl) {
      gbErrorEl.textContent = '';
      gbErrorEl.hidden = true;
    }
  }

  if (gbAuthorInput) {
    gbAuthorInput.addEventListener('input', () => {
      if (gbErrorEl && !gbErrorEl.hidden) {
        clearGuestbookErrors();
      }
    });
  }
  if (gbNoteInput) {
    gbNoteInput.addEventListener('input', () => {
      if (gbErrorEl && !gbErrorEl.hidden) {
        clearGuestbookErrors();
      }
    });
  }

  if (guestbookForm) {
    guestbookForm.addEventListener('submit', (event) => {
      event.preventDefault();

      const authorVal = (gbAuthorInput?.value || '').trim();
      const noteVal = (gbNoteInput?.value || '').trim();

      const invalidAuthor = authorVal.length < 2;
      const invalidNote = noteVal.length < 4;

      if (invalidAuthor || invalidNote) {
        if (gbAuthorInput && invalidAuthor) {
          gbAuthorInput.setAttribute('aria-invalid', 'true');
          gbAuthorInput.setAttribute('aria-describedby', 'guestbook-error');
        }
        if (gbNoteInput && invalidNote) {
          gbNoteInput.setAttribute('aria-invalid', 'true');
          gbNoteInput.setAttribute('aria-describedby', 'guestbook-error');
        }
        if (gbErrorEl) {
          gbErrorEl.textContent = invalidAuthor
            ? 'Please enter at least 2 characters for your name.'
            : 'Please enter at least 4 characters for your guestbook note.';
          gbErrorEl.hidden = false;
        }
        if (invalidAuthor && gbAuthorInput) {
          gbAuthorInput.focus();
        } else if (gbNoteInput) {
          gbNoteInput.focus();
        }
        return;
      }

      clearGuestbookErrors();

      const newEntry = {
        id: `visitor-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        author: authorVal.slice(0, 60),
        message: noteVal.slice(0, 240),
        createdAt: new Date().toISOString().slice(0, 10),
        isSample: false
      };

      hasStorageError = false;
      notes = [newEntry, ...notes].slice(0, 50);
      saveGuestbookNotes(notes);
      guestbookForm.reset();
      renderGuestbook();
      soundEngine?.playSuccess?.();
    });
  }

  loadGuestbookNotes();
  renderGuestbook();
}
