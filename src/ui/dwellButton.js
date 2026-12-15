export const FONT_DISPLAY = '"Space Grotesk", "Noto Sans Thai", system-ui, sans-serif';
export const FONT_BODY = '"Noto Sans Thai", "Space Grotesk", system-ui, sans-serif';

export function drawRoundRect(ctx, x, y, w, h, r = 12) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function wrapText(ctx, text, x, y, maxWidth, lineHeight, align = 'left') {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let current = '';

  for (const word of words) {
    const testLine = current ? `${current} ${word}` : word;
    if (ctx.measureText(testLine).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = testLine;
    }
  }
  if (current) lines.push(current);

  ctx.textAlign = align;
  let curY = y;
  for (const line of lines) {
    ctx.fillText(line, x, curY);
    curY += lineHeight;
  }
  return curY;
}

export function drawDwellButton(ctx, btn, dwellState = null) {
  const hovered = dwellState?.hoveredId === btn.id;
  const progress = hovered ? Math.max(0, Math.min(1, dwellState?.progress || 0)) : 0;
  const variant = btn.variant || 'primary';

  let bg = 'rgba(13, 27, 46, 0.9)';
  let border = '#366291';
  let accent = '#39ff6a';
  let textColor = '#eef6ff';

  if (variant === 'primary') {
    bg = hovered ? 'rgba(26, 56, 78, 0.96)' : 'rgba(14, 34, 54, 0.92)';
    border = hovered ? '#39ff6a' : '#2a8f58';
    accent = '#39ff6a';
  } else if (variant === 'danger') {
    bg = hovered ? 'rgba(72, 22, 32, 0.96)' : 'rgba(42, 16, 24, 0.92)';
    border = hovered ? '#ff6b78' : '#b83240';
    accent = '#ff4757';
  } else if (variant === 'amber') {
    bg = hovered ? 'rgba(66, 48, 18, 0.96)' : 'rgba(36, 28, 14, 0.92)';
    border = hovered ? '#ffc845' : '#9c7724';
    accent = '#ffc845';
  } else if (variant === 'subtle') {
    bg = hovered ? 'rgba(24, 44, 70, 0.92)' : 'rgba(12, 23, 38, 0.78)';
    border = hovered ? '#7dd3fc' : '#2c486b';
    accent = '#7dd3fc';
  }

  ctx.save();
  drawRoundRect(ctx, btn.x, btn.y, btn.w, btn.h, btn.radius ?? 12);
  ctx.fillStyle = bg;
  ctx.fill();

  if (progress > 0) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = `${accent}33`;
    ctx.fillRect(btn.x, btn.y, btn.w * progress, btn.h);
    ctx.fillStyle = accent;
    ctx.fillRect(btn.x, btn.y + btn.h - 5, btn.w * progress, 5);
    ctx.restore();
  }

  ctx.lineWidth = hovered ? 3 : 2;
  ctx.strokeStyle = border;
  drawRoundRect(ctx, btn.x, btn.y, btn.w, btn.h, btn.radius ?? 12);
  ctx.stroke();

  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fontSize = btn.fontSize || 22;
  ctx.font = `700 ${fontSize}px ${FONT_DISPLAY}`;
  const centerY = btn.sublabel ? btn.y + btn.h * 0.4 : btn.y + btn.h * 0.5;
  ctx.fillText(btn.label, btn.x + btn.w / 2, centerY);

  if (btn.sublabel) {
    ctx.font = `700 ${Math.max(15, fontSize - 4)}px ${FONT_BODY}`;
    ctx.fillStyle = btn.sublabelColor || '#a8c6e5';
    ctx.fillText(btn.sublabel, btn.x + btn.w / 2, btn.y + btn.h * 0.72);
  }
  ctx.restore();
}

export function drawHandCursor(ctx, input) {
  const pt = input?.pointer;
  if (!pt) return;
  const x = pt.x * 1280;
  const y = pt.y * 720;
  const progress = input?.dwell?.progress || 0;
  const isPinch = Boolean(input?.pinch?.active);

  ctx.save();
  // Outer glow
  ctx.beginPath();
  ctx.arc(x, y, isPinch ? 13 : 16, 0, Math.PI * 2);
  ctx.fillStyle = isPinch ? 'rgba(255, 200, 69, 0.25)' : 'rgba(57, 255, 106, 0.18)';
  ctx.fill();

  // Dwell progress ring
  if (progress > 0.02) {
    ctx.beginPath();
    ctx.arc(x, y, 22, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
    ctx.strokeStyle = '#39ff6a';
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  // Center dot
  ctx.beginPath();
  ctx.arc(x, y, isPinch ? 6 : 5, 0, Math.PI * 2);
  ctx.fillStyle = isPinch ? '#ffc845' : '#39ff6a';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#040811';
  ctx.stroke();
  ctx.restore();
}
