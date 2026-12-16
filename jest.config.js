// Prayer-time tests assume the phone is in Damascus; set here so it works on Windows too.
process.env.TZ = "Asia/Damascus";

module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  transform: { '^.+\\.tsx?$': ['ts-jest', { tsconfig: { jsx: 'react-jsx', esModuleInterop: true, strict: true, module: 'commonjs', target: 'es2020', isolatedModules: true, rootDir: __dirname, types: ['jest', 'node'] } }] },
};
