/**
 * LRgetBD Pro — Structured Production Logger
 * High-performance, contextual logging with log levels, error stack serialization,
 * and environment-aware suppression.
 */

export type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';

export interface LogContext {
  taskId?: string;
  mouzaId?: string;
  transportMode?: string;
  endpointType?: string;
  surveyType?: string;
  byteLength?: number;
  httpStatus?: number;
  [key: string]: unknown;
}

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  message: string;
  context?: LogContext;
}

class StructuredLogger {
  private isProduction = typeof process !== 'undefined' && process.env?.NODE_ENV === 'production';
  private inMemoryLogs: LogEntry[] = [];
  private maxInMemory = 1000;

  public setProductionMode(isProd: boolean) {
    this.isProduction = isProd;
  }

  public debug(message: string, context?: LogContext): void {
    this.log('DEBUG', message, context);
  }

  public info(message: string, context?: LogContext): void {
    this.log('INFO', message, context);
  }

  public warn(message: string, context?: LogContext): void {
    this.log('WARN', message, context);
  }

  public error(message: string, context?: LogContext): void {
    this.log('ERROR', message, context);
  }

  public getRecentLogs(): LogEntry[] {
    return [...this.inMemoryLogs];
  }

  public clearLogs(): void {
    this.inMemoryLogs = [];
  }

  private log(level: LogLevel, message: string, context?: LogContext): void {
    if (this.isProduction && level === 'DEBUG') {
      return;
    }

    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      message,
      context,
    };

    this.inMemoryLogs.push(entry);
    if (this.inMemoryLogs.length > this.maxInMemory) {
      this.inMemoryLogs.shift();
    }

    const formattedPrefix = `[${entry.timestamp}] [${level}]`;
    const contextStr = context && Object.keys(context).length > 0 
      ? JSON.stringify(context) 
      : '';

    switch (level) {
      case 'DEBUG':
        console.debug(`${formattedPrefix} ${message}`, contextStr);
        break;
      case 'INFO':
        console.info(`${formattedPrefix} ${message}`, contextStr);
        break;
      case 'WARN':
        console.warn(`${formattedPrefix} ${message}`, contextStr);
        break;
      case 'ERROR':
        console.error(`${formattedPrefix} ${message}`, contextStr);
        break;
    }
  }
}

export const logger = new StructuredLogger();
