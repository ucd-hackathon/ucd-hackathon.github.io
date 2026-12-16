const form = document.getElementById('feedback-entry');
const text = document.getElementById('feedback-text');
const count = document.getElementById('feedback-count');
const picker = document.getElementById('screenshots');
const zone = document.getElementById('drop-zone');
const previews = document.getElementById('previews');
const error = document.getElementById('file-error');
const send = document.getElementById('send-feedback');
const fields = document.getElementById('feedback-fields');
const photos = [];
let revision = 0;

function updateCount() {
  count.textContent = text.value.length + ' / ' + text.maxLength;
  text.setCustomValidity(text.value && !text.value.trim() ? 'Please describe what we could improve.' : '');
}
text.addEventListener('input', updateCount);

// Decode and re-encode locally. Original filenames and metadata stay off the server.
async function resize(file, limit) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', {alpha:false});
  let scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));
  try {
    for (let step = 0; step < 8; step++) {
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', step ? .8 : .9));
      if (!blob) break;
      if (blob.size <= limit) return blob;
      scale *= Math.min(.85, Math.sqrt(limit / blob.size));
    }
    throw new Error('Image processing failed');
  } finally { bitmap.close(); }
}

function addPreview(blob, filename) {
  const photo = {blob, url:URL.createObjectURL(blob)};
  photos.push(photo);
  const item = document.createElement('li');
  const image = new Image();
  image.src = photo.url;
  image.alt = filename;
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.textContent = 'Remove';
  remove.setAttribute('aria-label', 'Remove ' + filename);
  remove.onclick = () => {
    photos.splice(photos.indexOf(photo), 1);
    URL.revokeObjectURL(photo.url);
    item.remove();
    error.textContent = '';
    picker.focus();
  };
  item.append(image, remove);
  previews.append(item);
}

async function attach(files) {
  if (picker.disabled || fields.disabled || !files.length) return;
  error.textContent = '';
  if (photos.length + files.length > 5) {
    error.textContent = 'Choose up to five screenshots in total.';
    return;
  }
  const current = revision;
  picker.disabled = send.disabled = true;
  zone.classList.add('processing');
  try {
    for (const file of files) {
      if (!['image/png','image/jpeg'].includes(file.type) || file.size > 10 * 1024 * 1024) {
        error.textContent = 'Only PNG or JPG screenshots up to 10 MB each can be added.';
        continue;
      }
      try {
        const blob = await resize(file, 900000);
        if (revision !== current) return;
        addPreview(blob, file.name);
      } catch {
        if (revision !== current) return;
        error.textContent = 'An image could not be opened. Try a different PNG or JPG.';
      }
    }
  } finally {
    if (revision === current) {
      zone.classList.remove('processing');
      picker.disabled = send.disabled = false;
    }
  }
}

picker.onchange = () => {
  const files = [...picker.files];
  picker.value = '';
  attach(files);
};
zone.ondragover = event => {
  event.preventDefault();
  zone.classList.add('dragging');
};
zone.ondragleave = () => zone.classList.remove('dragging');
zone.ondrop = event => {
  event.preventDefault();
  zone.classList.remove('dragging');
  attach([...event.dataTransfer.files]);
};

export function showFeedback(user) {
  revision++;
  for (const photo of photos) URL.revokeObjectURL(photo.url);
  photos.length = 0;
  previews.replaceChildren();
  form.reset();
  error.textContent = '';
  zone.classList.remove('dragging','processing');
  picker.disabled = send.disabled = fields.disabled = false;
  updateCount();
  form.hidden = !user;
  document.getElementById('reply-email').value = user?.email || '';
}

export function onFeedback(submit) {
  form.onsubmit = event => {
    event.preventDefault();
    updateCount();
    if (send.disabled || fields.disabled || !form.reportValidity()) return;
    submit();
  };
}

export async function collectFeedback() {
  const screenshots = [];
  for (const {blob} of photos) {
    const limit = Math.floor(900000 / photos.length);
    const jpeg = blob.size > limit ? await resize(blob, limit) : blob;
    screenshots.push(new Uint8Array(await jpeg.arrayBuffer()));
  }
  return {message:text.value.trim(), name:document.getElementById('feedback-name').value.trim(), screenshots};
}
