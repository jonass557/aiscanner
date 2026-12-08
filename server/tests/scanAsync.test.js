import { jest } from '@jest/globals';

/**
 * Unit test (mocked dependencies, no database) for the async scan mode:
 *  - responds 202 immediately, before the AI pipeline finishes
 *  - the background job completes the Analysis and consumes ONE credit
 *  - a failing pipeline marks the Analysis failed and never charges a credit
 */
const flush = () => new Promise((r) => setTimeout(r, 20));

const makeAnalysis = () => {
  const doc = {
    _id: 'an1',
    status: 'pending',
    save: jest.fn(async () => doc),
  };
  return doc;
};

const setup = async ({ pipelineImpl }) => {
  jest.resetModules();
  const analysis = makeAnalysis();
  const pipeline = jest.fn(pipelineImpl);
  const deleteImage = jest.fn(async () => {});

  jest.unstable_mockModule('../src/models/Analysis.js', () => ({
    default: { create: jest.fn(async () => analysis) },
  }));
  jest.unstable_mockModule('../src/services/uploadService.js', () => ({
    uploadImage: jest.fn(async () => ({ url: 'http://img', publicId: 'pid' })),
    deleteImage,
  }));
  jest.unstable_mockModule('../src/services/analysis-engine/pipeline.js', () => ({ run: pipeline }));
  jest.unstable_mockModule('../src/services/vision/index.js', () => ({ isVisionConfigured: () => true }));
  jest.unstable_mockModule('../src/services/logService.js', () => ({ logScan: jest.fn(async () => {}) }));

  const { scanChart } = await import('../src/controllers/scanController.js');
  const user = {
    _id: 'u1',
    preferences: {},
    canScan: () => true,
    useScan: jest.fn(async () => {}),
    subscription: { scansRemaining: 4 },
  };
  const req = { user, file: { buffer: Buffer.from('x') }, body: {}, query: { async: '1' } };
  let resolveSent;
  const sent = new Promise((r) => { resolveSent = r; });
  const res = {
    statusCode: null,
    body: null,
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; resolveSent(); return this; },
  };
  const next = jest.fn((err) => resolveSent(err));
  // asyncHandler does not return its promise, so wait for the HTTP reply itself.
  const run = async () => {
    scanChart(req, res, next);
    await sent;
    if (next.mock.calls.length) throw next.mock.calls[0][0];
  };
  return { run, req, res, analysis, user, pipeline, deleteImage };
};

describe('POST /scan?async=1 (background job)', () => {
  it('replies 202 before the pipeline ends, then completes and charges one credit', async () => {
    let release;
    const gate = new Promise((r) => { release = r; });
    const { run, res, analysis, user } = await setup({
      pipelineImpl: async () => {
        await gate;
        return { analysis: { symbol: 'EURUSD', decision: 'BUY' }, meta: { aiProvider: 'mock' }, market: null };
      },
    });

    await run();
    expect(res.statusCode).toBe(202);
    expect(analysis.status).toBe('pending'); // pipeline still running
    expect(user.useScan).not.toHaveBeenCalled();

    release();
    await flush();
    expect(analysis.status).toBe('completed');
    expect(analysis.symbol).toBe('EURUSD');
    expect(user.useScan).toHaveBeenCalledTimes(1);
  });

  it('marks the analysis failed and does not charge a credit when the pipeline throws', async () => {
    const { run, res, analysis, user, deleteImage } = await setup({
      pipelineImpl: async () => { throw new Error('vision down'); },
    });

    await run();
    expect(res.statusCode).toBe(202);
    await flush();
    expect(analysis.status).toBe('failed');
    expect(analysis.error).toBe('vision down');
    expect(user.useScan).not.toHaveBeenCalled();
    expect(deleteImage).toHaveBeenCalledWith('pid');
  });
});
