// Headless Karma for CI and for local runs without a display (PRIV-A-47).
//   CHROME_BIN=/path/to/chrome npx ng test --watch=false --karma-config=karma.ci.conf.js
// Chrome's sandbox needs user namespaces that CI containers often lack, hence --no-sandbox; the browser only ever loads
// the app under test from localhost.
module.exports = function (config) {
  config.set({
    basePath: '',
    frameworks: ['jasmine', '@angular-devkit/build-angular'],
    plugins: [
      require('karma-jasmine'),
      require('karma-chrome-launcher'),
      require('@angular-devkit/build-angular/plugins/karma')
    ],
    client: { clearContext: false },
    reporters: ['progress'],
    browsers: ['ChromeHeadlessCI'],
    customLaunchers: {
      ChromeHeadlessCI: { base: 'ChromeHeadless', flags: ['--no-sandbox'] }
    },
    restartOnFileChange: false,
    singleRun: true
  });
};
