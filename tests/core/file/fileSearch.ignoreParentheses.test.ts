import { beforeEach, describe, expect, it } from 'vitest';
import { searchFiles } from '../../../src/core/file/fileSearch.js';
import { createTempDir } from '../../testing/tempDir.js';
import { createMockConfig, writeFixture } from '../../testing/testUtils.js';

// Folder and file names with parentheses (Next.js route groups, `report (1).txt`) are
// literal to `include`, `.gitignore` and `.repomixignore`. Ignore patterns handed to
// globby must read them the same way instead of as a regex-like group.
describe('fileSearch ignore patterns with parentheses', () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await createTempDir('repomix-ignore-parens-');
    await writeFixture(tmpDir, {
      'app/(marketing)/page.tsx': 'export {};\n',
      'app/marketing/page.tsx': 'export {};\n',
      '(auth)/login.ts': 'export {};\n',
      'auth/session.ts': 'export {};\n',
      'report (1).txt': 'copy\n',
      'report 1.txt': 'original\n',
    });
  });

  const allFiles = [
    '(auth)/login.ts',
    'app/(marketing)/page.tsx',
    'app/marketing/page.tsx',
    'auth/session.ts',
    'report (1).txt',
    'report 1.txt',
  ];

  const search = async (customPatterns: string[]): Promise<string[]> => {
    const config = createMockConfig({ cwd: tmpDir, ignore: { customPatterns } });
    const { filePaths } = await searchFiles(tmpDir, config);
    return filePaths.sort();
  };

  const allFilesExcept = (...excluded: string[]): string[] => allFiles.filter((file) => !excluded.includes(file));

  it.each([
    ['app/(marketing)/**', 'app/(marketing)/page.tsx'],
    ['app/(marketing)', 'app/(marketing)/page.tsx'],
    ['**/(marketing)/', 'app/(marketing)/page.tsx'],
    ['(auth)/**', '(auth)/login.ts'],
    ['* (1).txt', 'report (1).txt'],
  ])('reads the parentheses in `%s` literally', async (pattern, excluded) => {
    expect(await search([pattern])).toEqual(allFilesExcept(excluded));
  });

  it('reads the parentheses in .git/info/exclude literally, as git does', async () => {
    await writeFixture(tmpDir, { '.git/info/exclude': 'app/(marketing)/\n(auth)/\n* (1).txt\n' });

    expect(await search([])).toEqual(allFilesExcept('(auth)/login.ts', 'app/(marketing)/page.tsx', 'report (1).txt'));
  });

  it.each(['app/\\(marketing\\)/**', 'app/@(\\(marketing\\))/**'])(
    'keeps the already escaped pattern `%s` working',
    async (pattern) => {
      expect(await search([pattern])).toEqual(allFilesExcept('app/(marketing)/page.tsx'));
    },
  );

  it.each([
    ['(auth|marketing)/**', ['auth/session.ts']],
    ['@(auth)/**', ['auth/session.ts']],
    ['app/!(marketing)/**', ['app/(marketing)/page.tsx']],
  ])('keeps the glob syntax in `%s`', async (pattern, excluded) => {
    expect(await search([pattern])).toEqual(allFilesExcept(...excluded));
  });
});
