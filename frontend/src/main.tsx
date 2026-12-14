import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
// 글꼴을 앱과 함께 묶어서 배포한다 (외부 CDN 이 막힌 학교 네트워크에서도 보이도록)
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import 'pretendard-jp/dist/web/variable/pretendardvariable-jp-dynamic-subset.css';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
