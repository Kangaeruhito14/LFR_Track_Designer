import type { AstroIntegration } from 'astro';

export function filesToStore(files: readonly string[]): string[];
export function offline(): AstroIntegration;
