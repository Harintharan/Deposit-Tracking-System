import { Request, Response, NextFunction } from 'express';
import logger from '../logger';


export function errorHandler(
  err: Error,
  req: Request,
  res: Response,

  _next: NextFunction
): void {
  const statusCode = 500;

  logger.error('Unhandled error', {
    method: req.method,
    path:   req.path,
    error:  err.message,
  });

  res.status(statusCode).json({
    success: false,
    error: 'INTERNAL_SERVER_ERROR',
    message:
      process.env.NODE_ENV === 'production'
        ? 'An unexpected error occurred'
        : err.message,
  });
}


export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    error: 'NOT_FOUND',
    message: `Route ${req.method} ${req.path} not found`,
  });
}
