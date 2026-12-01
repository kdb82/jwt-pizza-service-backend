const mockListen = jest.fn();
const mockStartReporting = jest.fn();
const mockErrorLogger = jest.fn().mockResolvedValue();

jest.mock('../service.js', () => ({ listen: mockListen }));
jest.mock('../metrics.js', () => ({ startReporting: mockStartReporting }));
jest.mock('../logger.js', () => ({ errorLogger: mockErrorLogger }));

afterEach(() => {
  jest.restoreAllMocks();
});

test('server listens on port 3000 by default', () => {
  const originalArgv = process.argv;
  process.argv = ['node', 'src/index.js'];

  try {
    require('../index.js');
  } finally {
    process.argv = originalArgv;
  }

  expect(mockListen).toHaveBeenCalledWith(3000, expect.any(Function));
});

test('server listens on the command-line port', () => {
  const originalArgv = process.argv;
  process.argv = ['node', 'src/index.js', '4000'];
  jest.resetModules();
  mockListen.mockClear();

  try {
    require('../index.js');
  } finally {
    process.argv = originalArgv;
  }

  expect(mockListen).toHaveBeenCalledWith('4000', expect.any(Function));
});

test('server logs the port after it starts listening', () => {
  const originalArgv = process.argv;
  process.argv = ['node', 'src/index.js', '4000'];
  jest.resetModules();
  mockListen.mockImplementationOnce((port, callback) => callback());
  const log = jest.spyOn(console, 'log').mockImplementation(() => {});

  try {
    require('../index.js');
  } finally {
    process.argv = originalArgv;
  }

  expect(log).toHaveBeenCalledWith('Server started on port 4000');
  expect(mockStartReporting).toHaveBeenCalled();
  log.mockRestore();
});

// Loads index.js with process.on and process.exit stubbed, and returns the registered handlers.
function loadWithFatalHandlers() {
  jest.resetModules();
  mockErrorLogger.mockClear();
  const handlers = {};
  jest.spyOn(process, 'on').mockImplementation((event, handler) => {
    handlers[event] = handler;
    return process;
  });
  const exit = jest.spyOn(process, 'exit').mockImplementation(() => {});
  require('../index.js');
  return { handlers, exit };
}

test('uncaught exceptions are logged once and exit the process', async () => {
  const { handlers, exit } = loadWithFatalHandlers();
  const error = new Error('boom');

  await handlers.uncaughtException(error);
  await handlers.uncaughtException(new Error('second'));

  expect(mockErrorLogger).toHaveBeenCalledTimes(1);
  expect(mockErrorLogger).toHaveBeenCalledWith(error);
  expect(exit).toHaveBeenCalledTimes(1);
  expect(exit).toHaveBeenCalledWith(1);
});

test('unhandled rejections without an Error are logged as one', async () => {
  const { handlers, exit } = loadWithFatalHandlers();

  await handlers.unhandledRejection('not an error');

  expect(mockErrorLogger).toHaveBeenCalledWith(new Error('Unhandled rejection'));
  expect(exit).toHaveBeenCalledWith(1);
});
