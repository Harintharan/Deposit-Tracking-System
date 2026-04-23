import winston from 'winston';

const { combine, colorize, printf, timestamp, json } = winston.format;

// ── Dev format: [INFO] message  key=value key=value ───────────────────────
const devFormat = combine(
  colorize({ all: true }),
  printf(({ level, message, ...meta }) => {
    // Render extra fields as key=value pairs inline (skip internal winston keys)
    const skip = new Set(['service', 'splat']);
    const extras = Object.entries(meta)
      .filter(([k]) => !skip.has(k))
      .map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : v}`)
      .join('  ');
    return extras ? `[${level}] ${message}  ${extras}` : `[${level}] ${message}`;
  })
);

// ── Prod format: structured JSON (for log aggregators) ───────────────────
const prodFormat = combine(timestamp(), json());

const logger = winston.createLogger({
  level: 'info',
  format: process.env.NODE_ENV === 'production' ? prodFormat : devFormat,
  transports: [new winston.transports.Console()],
});

export default logger;
