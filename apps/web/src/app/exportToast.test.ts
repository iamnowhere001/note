import { describe, expect, it } from 'vitest';
import { savedDownloadName, savedExportNotice } from './exportToast.ts';

describe('导出成功提示（M185-03）', () => {
  it('从 MediaStore 返回路径只取文件名（Android 提示不带应用私有路径）', () => {
    expect(savedDownloadName('Download/note/note-backup-20270101.zip')).toBe('note-backup-20270101.zip');
    expect(savedDownloadName('note-backup.zip')).toBe('note-backup.zip');
  });

  it('Android 提示已保存到「下载/note」且不给打开所在位置动作；桌面给路径与动作；网页不给动作', () => {
    expect(savedExportNotice('Download/note/note-backup.zip', 'android')).toEqual({
      message: '已保存到「下载/note」：note-backup.zip',
      reveal: false,
    });
    expect(savedExportNotice('/Users/me/Downloads/note-backup.zip', 'macos')).toEqual({
      message: '已导出到 /Users/me/Downloads/note-backup.zip',
      reveal: true,
    });
    expect(savedExportNotice('/tmp/a.md', 'web')).toEqual({ message: '已导出到 /tmp/a.md', reveal: false });
  });
});
