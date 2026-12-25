import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const currentDir = path.dirname( fileURLToPath( import.meta.url ));
const distEsmPath = path.resolve( currentDir, '../../dist/heap.js' );
const distCjsPath = path.resolve( currentDir, '../../dist/heap.cjs' );
const requireCjs = createRequire( import.meta.url );

describe( 'Built ESM & CJS Dual Package Exports', () =>
{
    beforeEach(() =>
    {
        vi.clearAllMocks();
    });

    afterEach(() =>
    {
        vi.clearAllMocks();
    });

    it( 'imports dist/heap.js cleanly in Node.js ESM with default and named exports', async () =>
    {
        // Arrange
        const esmUrl = pathToFileURL( distEsmPath ).href;

        // Act
        const mod = await import( esmUrl );
        const defaultHeap = new mod.default();
        const namedHeap = new mod.Heap();
        defaultHeap.push( 3 ).push( 1 ).push( 2 );
        namedHeap.push( 30 ).push( 10 ).push( 20 );

        // Assert
        expect( mod.Heap ).toBe( mod.default );
        expect( defaultHeap.pop()).toBe( 1 );
        expect( namedHeap.pop()).toBe( 10 );
    });

    it( 'requires dist/heap.cjs cleanly in Node.js CJS with direct, default, and named exports', () =>
    {
        // Arrange & Act
        const mod = requireCjs( distCjsPath );
        const directHeap = new mod();
        const defaultHeap = new mod.default();
        const namedHeap = new mod.Heap();
        directHeap.push( 300 ).push( 100 ).push( 200 );
        defaultHeap.push( 3 ).push( 1 ).push( 2 );
        namedHeap.push( 30 ).push( 10 ).push( 20 );

        // Assert
        expect( typeof mod ).toBe( 'function' );
        expect( mod.default ).toBe( mod );
        expect( mod.Heap ).toBe( mod );
        expect( directHeap.pop()).toBe( 100 );
        expect( defaultHeap.pop()).toBe( 1 );
        expect( namedHeap.pop()).toBe( 10 );
    });
});
