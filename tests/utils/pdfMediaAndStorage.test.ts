import { describe, expect, it, vi, afterEach } from 'vitest';

const storageMocks = vi.hoisted(() => ({
  ref: vi.fn((_s: any, path: string) => ({ fullPath: path })),
  uploadBytes: vi.fn(async (storageRef: any) => ({ ref: storageRef })),
  getDownloadURL: vi.fn(async (storageRef: any) => `https://cdn.example.com/${storageRef.fullPath}`),
}));

const pdfInstance = vi.hoisted(() => ({
  internal: { pageSize: { getWidth: () => 210, getHeight: () => 297 } },
  lastAutoTable: { finalY: 140 },
  setFillColor: vi.fn(),
  setDrawColor: vi.fn(),
  setTextColor: vi.fn(),
  setFont: vi.fn(),
  setFontSize: vi.fn(),
  rect: vi.fn(),
  roundedRect: vi.fn(),
  text: vi.fn(),
  splitTextToSize: vi.fn((t: string) => [t]),
  addPage: vi.fn(),
  getNumberOfPages: vi.fn(() => 1),
  setPage: vi.fn(),
  output: vi.fn(() => new Blob(['%PDF-1.4'], { type: 'application/pdf' })),
}));

vi.mock('firebase/storage', () => storageMocks);
vi.mock('../../src/firebase', () => ({ storage: {} }));
vi.mock('jspdf', () => ({
  jsPDF: class MockJsPDF {
    constructor() {
      return pdfInstance;
    }
  },
}));
vi.mock('jspdf-autotable', () => ({
  default: vi.fn(),
}));

import { buildStorageObjectPath, uploadMediaWithFallback } from '../../src/utils/storageUpload';
import {
  blobToDataUrl,
  compressImageFile,
  extractYouTubeId,
  getStoryGradientClass,
  getVideoPreviewThumbnail,
  isDirectVideoStream,
  isValidMediaTokenOrUrl,
  parseEmbedVideoUrl,
  prepareVideoUpload,
  resolveMediaSrc,
  sanitizeStoredMediaUrl,
} from '../../src/utils/mediaUtils';
import { generateRoutinesPdf, triggerBlobDownload } from '../../src/utils/routinesPdfExport';
import {
  computeMonthlyReportSummary,
  formatMonthLabelEs,
  generateMonthlyProgressPdf,
  getAvailableReportMonths,
} from '../../src/utils/monthlyPdfReport';
import type { UserProfile, WorkoutRoutine } from '../../src/types';

const sampleProfile: UserProfile = {
  uid: 'u1',
  displayName: 'Alba Test',
  username: 'alba',
  bio: '',
  photoUrl: '',
  coverUrl: '',
  goal: 'hypertrophy',
  level: 'intermediate',
  weeklyTargetDays: 4,
  inactivityThresholdDays: 3,
  notificationsEnabled: true,
  reminderHour: '18:00',
  lastAttendanceDate: '2026-03-08',
  membershipTier: 'pro',
  heightCm: 175,
  createdAt: null,
  updatedAt: null,
};

const sampleRoutine: WorkoutRoutine = {
  id: 'r1',
  userId: 'u1',
  title: 'Torso Hipertrofia',
  focus: 'hypertrophy',
  discipline: 'hypertrophy',
  scheduledDays: ['lun', 'jue'],
  estimatedMinutes: 55,
  assignedByCoach: true,
  exercises: [
    { id: 'e1', name: 'Press Banca', muscleGroup: 'Pecho', sets: 4, reps: '8-10', weightKg: 80, restSeconds: 90 },
  ],
};

describe('storageUpload', () => {
  afterEach(() => {
    storageMocks.uploadBytes.mockReset();
    storageMocks.uploadBytes.mockImplementation(async (r: any) => ({ ref: r }));
  });

  it('builds scoped paths for all categories and uploads valid files/dataUrls', async () => {
    expect(buildStorageObjectPath({ uid: 'u1', category: 'public_photo', ext: 'jpg' })).toContain('users/u1/public/photos/');
    expect(buildStorageObjectPath({ uid: 'u1', category: 'private_photo', ext: 'jpg' })).toContain('users/u1/private/photos/');
    expect(buildStorageObjectPath({ uid: 'u1', category: 'food_scan', ext: 'png' })).toContain('users/u1/food-scans/');
    expect(buildStorageObjectPath({ uid: 'u1', category: 'video', ext: 'mp4' })).toContain('users/u1/public/videos/');
    expect(buildStorageObjectPath({ uid: 'u1', category: 'private_video', ext: 'webm' })).toContain('users/u1/private/videos/');
    expect(buildStorageObjectPath({ uid: 'u1', category: 'audio', ext: 'ogg' })).toContain('users/u1/audios/');
    expect(buildStorageObjectPath({ uid: 'u1', category: 'private_audio', ext: 'm4a' })).toContain('users/u1/private/audios/');
    expect(buildStorageObjectPath({ uid: 'u1', category: 'document', ext: 'pdf' })).toContain('users/u1/private/documents/');
    expect(buildStorageObjectPath({ uid: 'u1', category: 'dm', ext: 'jpg', conversationId: 'u1__u2' })).toContain('conversations/u1__u2/media/');
    expect(buildStorageObjectPath({ uid: 'u1', category: 'posts', ext: 'webp' })).toContain('users/u1/posts/');

    // Non-data URL passthrough
    await expect(
      uploadMediaWithFallback({ uid: 'u1', category: 'avatars', mediaSource: 'https://cdn.example.com/a.jpg' })
    ).resolves.toBe('https://cdn.example.com/a.jpg');

    // Data URL upload
    const url = await uploadMediaWithFallback({
      uid: 'u1',
      category: 'avatars',
      mediaSource: 'data:image/png;base64,iVBORw0KGgo=',
    });
    expect(url).toContain('https://cdn.example.com/users/u1/avatars/');

    // Document category validation
    await expect(
      uploadMediaWithFallback({
        uid: 'u1',
        category: 'document',
        mediaSource: new Blob(['hello'], { type: 'application/pdf' }) as any,
      })
    ).resolves.toContain('.pdf');

    await expect(
      uploadMediaWithFallback({
        uid: 'u1',
        category: 'document',
        mediaSource: new Blob(['bad'], { type: 'application/x-msdownload' }) as any,
      })
    ).rejects.toThrow('Documento no permitido');

    // Storage failure falls back to compact dataUrl
    storageMocks.uploadBytes.mockRejectedValueOnce(new Error('network error'));
    const fallbackRes = await uploadMediaWithFallback({
      uid: 'u1',
      category: 'avatars',
      mediaSource: 'data:image/jpeg;base64,/9j/4AAQ',
    });
    expect(fallbackRes).toBe('data:image/jpeg;base64,/9j/4AAQ');
  });
});

describe('mediaUtils', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('resolves presets, sanitizes URLs, and parses YouTube/Vimeo/video URLs', () => {
    expect(getStoryGradientClass('emerald')).toContain('emerald');
    expect(getStoryGradientClass('nonexistent')).toContain('#F04E23');

    expect(resolveMediaSrc('preset:iron')).toBeTruthy();
    expect(resolveMediaSrc('https://cdn.example.com/img.png')).toBe('https://cdn.example.com/img.png');
    expect(resolveMediaSrc('http://insecure.example.com/img.png')).toBe('');
    expect(resolveMediaSrc('data:image/png;base64,AAA')).toBe('data:image/png;base64,AAA');

    expect(isValidMediaTokenOrUrl('preset:iron', 1000)).toBe(true);
    expect(isValidMediaTokenOrUrl('http://bad.com', 1000)).toBe(false);
    expect(sanitizeStoredMediaUrl('preset:iron', 1000)).toBe('preset:iron');
    expect(sanitizeStoredMediaUrl('https://cdn.example.com/a.jpg', 1000)).toBe('https://cdn.example.com/a.jpg');
    expect(sanitizeStoredMediaUrl('data:image/png;base64,AAAA', 100)).toBe('data:image/png;base64,AAAA');
    expect(sanitizeStoredMediaUrl('javascript:alert(1)', 100)).toBe('');

    expect(extractYouTubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeId('https://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeId('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeId('https://vimeo.com/123456')).toBeNull();
    expect(getVideoPreviewThumbnail('https://youtu.be/dQw4w9WgXcQ')).toContain('i.ytimg.com');

    expect(isDirectVideoStream('https://cdn.example.com/clip.mp4?t=1')).toBe(true);
    expect(isDirectVideoStream('data:video/webm;base64,AA')).toBe(true);
    expect(isDirectVideoStream('https://youtube.com/watch?v=123456')).toBe(false);

    expect(parseEmbedVideoUrl('https://youtu.be/dQw4w9WgXcQ')?.kind).toBe('youtube');
    expect(parseEmbedVideoUrl('https://vimeo.com/1234567')?.kind).toBe('vimeo');
    expect(parseEmbedVideoUrl('https://cdn.example.com/clip.mp4')?.kind).toBe('video');
    expect(parseEmbedVideoUrl('http://bad.com/clip.mp4')).toBeNull();
  });

  it('handles compressImageFile, blobToDataUrl, and prepareVideoUpload validation/mocks', async () => {
    await expect(compressImageFile({ type: 'image/gif', size: 100 } as File)).rejects.toThrow('JPG, PNG o WebP');
    await expect(compressImageFile({ type: 'image/png', size: 20 * 1024 * 1024 } as File)).rejects.toThrow('15 MB');

    class MockImage {
      width = 2000;
      height = 1000;
      onload: any = null;
      onerror: any = null;
      set src(_v: string) {
        setTimeout(() => this.onload?.(), 0);
      }
    }
    const mockCtx = { clearRect: vi.fn(), drawImage: vi.fn() };
    const mockCanvas = {
      width: 0,
      height: 0,
      getContext: () => mockCtx,
      toDataURL: () => 'data:image/webp;base64,AAAA',
    };
    vi.stubGlobal('Image', MockImage);
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:mock', revokeObjectURL: vi.fn() });
    vi.stubGlobal('document', { createElement: () => mockCanvas });

    const compressed = await compressImageFile({ type: 'image/png', size: 1024 } as File);
    expect(compressed).toBe('data:image/webp;base64,AAAA');

    class MockFileReader {
      result = 'data:video/mp4;base64,AAAA';
      onload: any = null;
      onerror: any = null;
      readAsDataURL() {
        setTimeout(() => this.onload?.(), 0);
      }
    }
    vi.stubGlobal('FileReader', MockFileReader);
    const dataUrl = await blobToDataUrl(new Blob(['abc']), 5000);
    expect(dataUrl).toBe('data:video/mp4;base64,AAAA');

    await expect(prepareVideoUpload({ type: 'image/png', size: 100 } as File)).rejects.toThrow('video válido');
    const smallVid = await prepareVideoUpload({ type: 'video/mp4', size: 1000 } as File, 50000);
    expect(smallVid).toContain('data:video/mp4');
  });
});

describe('routinesPdfExport & monthlyPdfReport', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('generates routines PDF and monthly progress PDF with mocked jsPDF', async () => {
    await expect(generateRoutinesPdf({ profile: sampleProfile, routines: [] })).rejects.toThrow('No hay rutinas');

    const routinesPdf = await generateRoutinesPdf({
      profile: sampleProfile,
      routines: [sampleRoutine],
      filterLabel: 'Todas',
    });
    expect(routinesPdf.filename).toContain('alba-fitness-rutinas-alba-test-');
    expect(routinesPdf.blob.type).toBe('application/pdf');

    // triggerBlobDownload
    const click = vi.fn();
    const appendChild = vi.fn();
    const removeChild = vi.fn();
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:url', revokeObjectURL: vi.fn() });
    vi.stubGlobal('document', {
      createElement: () => ({ href: '', download: '', click }),
      body: { appendChild, removeChild },
    });
    vi.stubGlobal('window', { setTimeout: (fn: () => void) => { fn(); return 1; } });
    triggerBlobDownload(routinesPdf.blob, routinesPdf.filename);
    expect(click).toHaveBeenCalledTimes(1);

    // Monthly report summary + PDF
    expect(formatMonthLabelEs('2026-03')).toBe('Marzo 2026');
    const months = getAvailableReportMonths(
      [{ id: '1', userId: 'u1', dateKey: '2026-03-05', routineId: 'r1', routineName: 'Torso Hipertrofia', durationMinutes: 55, notes: '' }],
      [{ id: 'w1', userId: 'u1', dateKey: '2026-03-06', weightKg: 74.5, notes: '' }]
    );
    expect(months).toContain('2026-03');

    const input = {
      monthKey: '2026-03',
      userEmail: 'alba@example.com',
      profile: sampleProfile,
      tier: 'pro' as const,
      isAdmin: false,
      logs: [
        { id: '1', userId: 'u1', dateKey: '2026-03-05', routineId: 'r1', routineName: 'Torso Hipertrofia', durationMinutes: 55, notes: 'Bien' },
      ],
      weights: [
        { id: 'w1', userId: 'u1', dateKey: '2026-03-01', weightKg: 75.2, notes: '' },
        { id: 'w2', userId: 'u1', dateKey: '2026-03-10', weightKg: 74.4, notes: 'Ligera bajada' },
      ],
      routines: [sampleRoutine],
      trainerNote: 'Buen progreso en banca.',
    };
    const summary = computeMonthlyReportSummary(input);
    expect(summary.sessionsCount).toBe(1);
    expect(summary.weightDeltaKg).toBe(-0.8);
    expect(summary.bmi).not.toBeNull();

    const monthlyPdf = await generateMonthlyProgressPdf(input);
    expect(monthlyPdf.filename).toBe('alba-fitness-reporte-alba-test-2026-03.pdf');
    expect(monthlyPdf.blob.type).toBe('application/pdf');
  });
});
