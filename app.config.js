// 나머지 설정은 모두 app.json 에 있다. 여기서는 Android 푸시(Firebase) 설정 파일만 있으면 연결한다. 없어도 앱은 그대로 빌드된다.
// 빌드 서버: EAS 환경 변수 GOOGLE_SERVICES_JSON(파일). 내 컴퓨터: 이 폴더의 google-services.json(커밋하지 않는다).
const fs = require('node:fs');
const path = require('node:path');

const local = path.join(__dirname, 'google-services.json');

module.exports = ({ config }) => {
  const file = process.env.GOOGLE_SERVICES_JSON || (fs.existsSync(local) ? './google-services.json' : null);
  return file ? { ...config, android: { ...config.android, googleServicesFile: file } } : config;
};
