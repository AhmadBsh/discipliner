module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  transform: { '^.+\\.tsx?$': ['ts-jest', { tsconfig: { jsx: 'react-jsx', esModuleInterop: true, strict: true, module: 'commonjs', target: 'es2020', isolatedModules: true, rootDir: __dirname, types: ['jest', 'node'] } }] },
};
