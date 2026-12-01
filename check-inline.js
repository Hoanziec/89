
const state={name:'',studentClass:'',completed:new Set(),answers:{},idea:{},layers:{}};let current=1,t1Timer=null,t2Timer=null;const screens=25;
// Firebase: điền Web config từ Project settings > General > Your apps.
const FIREBASE_CONFIG={apiKey:'PASTE_API_KEY',authDomain:'PASTE_AUTH_DOMAIN',projectId:'PASTE_PROJECT_ID',appId:'PASTE_APP_ID'};
let fbAuth=null,fbDb=null,fbReady=false,studentUid=null,currentAttemptId=null,cloudSaveQueue=Promise.resolve();
function firebaseConfigured(){return FIREBASE_CONFIG.apiKey!=='PASTE_API_KEY'&&FIREBASE_CONFIG.projectId!=='PASTE_PROJECT_ID'}
function initFirebase(){try{if(!firebaseConfigured()||!window.firebase)return false;if(!firebase.apps.length)firebase.initializeApp(FIREBASE_CONFIG);fbAuth=firebase.auth();fbDb=firebase.firestore();fbReady=true;fbAuth.signInAnonymously().then(c=>{studentUid=c.user.uid;if(state.name&&state.studentClass)syncCloudProgress()}).catch(e=>console.warn('Firebase anonymous auth:',e));fbAuth.onAuthStateChanged(u=>{if(u&&u.isAnonymous){studentUid=u.uid;if(state.name&&state.studentClass)syncCloudProgress()}});return true}catch(e){console.error('Firebase init:',e);return false}}
function makeAttemptId(){return 'a_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,8)}
function learningScore(){const checks=[['n1q1','B'],['n1q2','A'],['n1videoq1','Thìa kim loại'],['n1videoq2','A'],['n2q1','A'],['n2t2','2'],['n2t3','3']];let correct=0,wrong=0,answered=0;for(const [k,v] of checks){if(state.answers[k]!==undefined&&state.answers[k]!==null&&state.answers[k]!==''){answered++;if(String(state.answers[k])===v)correct++;else wrong++}}return {correct,wrong,answered,total:checks.length,percentCorrect:answered?Math.round(correct/answered*100):0,percentWrong:answered?Math.round(wrong/answered*100):0}}
function cloudPayload(){return {studentUid,name:state.name,studentClass:state.studentClass,completed:[...state.completed],answers:state.answers,idea:state.idea,layers:state.layers,learningScore:learningScore(),activePage:current,updatedAt:firebase.firestore.FieldValue.serverTimestamp()}}
function syncCloudProgress(){if(!fbReady||!studentUid||!state.name||!state.studentClass||!currentAttemptId)return;const payload=cloudPayload();cloudSaveQueue=cloudSaveQueue.then(async()=>{const studentRef=fbDb.collection('students').doc(studentUid);await studentRef.set({uid:studentUid,name:state.name,studentClass:state.studentClass,lastSeenAt:firebase.firestore.FieldValue.serverTimestamp(),latestAttemptId:currentAttemptId,latestScore:payload.learningScore},{merge:true});const attemptRef=studentRef.collection('attempts').doc(currentAttemptId);const existing=await attemptRef.get();await attemptRef.set({...payload,...(!existing.exists?{startedAt:firebase.firestore.FieldValue.serverTimestamp()}: {})},{merge:true})}).catch(e=>{console.warn('Cloud save failed:',e);});}
function openTeacherPanel(){const p=$('teacherPanel');p.style.display='block';if(!fbReady){$('teacherStatus').textContent='Chưa kết nối Firebase: cần điền Web config trong index.html.';$('teacherLoginMsg').textContent='Website chưa được cấu hình Firebase.'}else if(fbAuth.currentUser&&!fbAuth.currentUser.isAnonymous){verifyTeacherAndLoad()} }
function closeTeacherPanel(){$('teacherPanel').style.display='none'}
async function teacherLoginNow(){if(!fbReady){$('teacherLoginMsg').textContent='Chưa cấu hình Firebase Web config.';return}const email=$('teacherEmail').value.trim(),password=$('teacherPassword').value;if(!email||!password){$('teacherLoginMsg').textContent='Nhập email và mật khẩu.';return}try{await fbAuth.signInWithEmailAndPassword(email,password);await verifyTeacherAndLoad()}catch(e){$('teacherLoginMsg').textContent='Đăng nhập không thành công: '+(e.message||e.code)}}
async function verifyTeacherAndLoad(){const u=fbAuth.currentUser;if(!u||u.isAnonymous)return;try{const d=await fbDb.collection('teachers').doc(u.uid).get();if(!d.exists||d.data().role!=='teacher'||d.data().active!==true){$('teacherLoginMsg').textContent='Tài khoản chưa được cấp quyền giáo viên trong teachers/{UID}.';await fbAuth.signOut();return}$('teacherLogin').style.display='none';$('teacherDashboard').style.display='block';$('teacherStatus').textContent='Đã đăng nhập: '+u.email;await loadTeacherData()}catch(e){$('teacherLoginMsg').textContent='Không thể kiểm tra quyền: '+e.message}}
async function loadTeacherData(){if(!fbReady||!fbAuth.currentUser)return;try{const snap=await fbDb.collection('students').get();let attempts=0,html='';for(const doc of snap.docs){const d=doc.data();const at=await doc.ref.collection('attempts').orderBy('updatedAt','desc').get();attempts+=at.size;const score=d.latestScore||{};html+=`<div class="question"><h3>${escapeHtml(d.name||'Chưa có tên')} – Lớp ${escapeHtml(d.studentClass||'')}</h3><p>Lượt tham gia: ${at.size} · Đúng: ${score.correct||0} · Sai: ${score.wrong||0} · Tỷ lệ đúng: ${score.percentCorrect||0}% · Tỷ lệ sai: ${score.percentWrong||0}%</p><details><summary>Xem lịch sử từng lần tham gia</summary>${at.docs.map(a=>{const x=a.data(),z=x.learningScore||{};return `<div class="explain">${escapeHtml(a.id)} · Đúng ${z.correct||0}, sai ${z.wrong||0}, đã trả lời ${z.answered||0}/${z.total||6}<br><b>Câu tự luận Tình huống 3:</b> ${escapeHtml(x.answers?.n2reason||'Chưa có')}<br><b>Giải thích ý tưởng:</b> ${escapeHtml(x.idea?.reason||'Chưa có')}</div>`}).join('')}</details></div>`} $('teacherStudentCount').textContent=snap.size;$('teacherAttemptCount').textContent=attempts;$('teacherStudents').innerHTML=html||'<p>Chưa có học sinh nào đồng bộ lên Firebase.</p>'}catch(e){$('teacherStudents').textContent='Lỗi tải dữ liệu: '+e.message}}
async function teacherLogout(){if(fbAuth)await fbAuth.signOut();$('teacherDashboard').style.display='none';$('teacherLogin').style.display='block';$('teacherStatus').textContent='Đã đăng xuất'}
function escapeHtml(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}

function $(id){return document.getElementById(id)}
function setBadges(){for(let i=2;i<=21;i++)if($('b'+i))$('b'+i).textContent=state.name?'👤 '+state.name+(state.studentClass?' · Lớp '+state.studentClass:''):'';if($('finalName'))$('finalName').textContent=state.name||'Học sinh';if($('finalClass'))$('finalClass').textContent=state.studentClass||'';updateLessonMenu()}
function stageFor(n){if(n===1)return 1;if(n===22||n===23)return 2;if(n===24)return 3;if(n===25)return 4;if(n>=2&&n<=21)return 2;return 1}
function updateStageNav(){const stage=stageFor(current);const ids=[['stageHome',1],['stageLearning',2],['stageReview',3],['stageExpand',4]];ids.forEach(([id,num],idx)=>{const b=$(id);if(!b)return;b.classList.toggle('active',idx+1===stage);b.classList.toggle('done',false);b.disabled=false;});updateLessonMenu()}
function stageGo(n){if(n===1){navigate(1);return}if(n===22){navigate(22);return}if(n===24){navigate(24);return}if(n===25){navigate(25);return}}
function openLessonMenu(){navigate(23)}
function allPagesComplete(pages){return pages.every(p=>isPageComplete(p));}
function stageIsComplete(n){
  if(n===2)return allPagesComplete([2,3]);
  if(n===6)return allPagesComplete([6,7,8,9,10,11,12,13,14,16,17]);
  if(n===18)return allPagesComplete([18]);
  return false;
}
function updateLessonMenu(){const c=$('lessonChallenge'),e=$('lessonExplore'),i=$('lessonIdea');if(!c)return;const challengeDone=stageIsComplete(2),exploreDone=stageIsComplete(6);c.disabled=false;e.disabled=!challengeDone;i.disabled=!exploreDone;$('challengeStatus').textContent=challengeDone?'Có thể xem lại phần này':'Bắt đầu bài học';$('exploreStatus').textContent=exploreDone?'Có thể xem lại phần này':challengeDone?'Đã mở – tiếp tục bước 2':'Mở sau khi hoàn thành Thử thách';$('ideaStatus').textContent=exploreDone?'Đã mở – tiếp tục bước 3':'Mở sau khi hoàn thành Khám phá'}
function openLessonStage(n){
  const unlocked=n===2?true:n===6?stageIsComplete(2):n===18?stageIsComplete(6):false;
  if(!unlocked){toast('Em cần hoàn thành tất cả các trang của phần trước theo đúng thứ tự nhé.');return}
  navigate(n);
}
function navigate(n){
  if(n<1||n>screens)return;
  const menuPage=[1,22,23,24,25].includes(n);
  const enteringStage=current===23 && [2,6,18].includes(n);
  if(!menuPage && !enteringStage){
    if(n<current){
      // Cho phép quay lại trang trước đó.
    }else if(n>current){
      const expected=nextTargets[current];
      if(expected!==n){toast('Em cần đi theo đúng thứ tự từng trang, không thể bỏ qua nội dung.');return}
      if(!isPageComplete(current)){state.completed.delete(current);saveProgress();disableNext(current);toast('Em hãy hoàn thành hoạt động của trang hiện tại trước khi sang trang tiếp theo nhé.');return}
      state.completed.add(current);saveProgress();
    }
  }
  if(enteringStage){
    const unlocked=n===2 || (n===6 && stageIsComplete(2)) || (n===18 && stageIsComplete(6));
    if(!unlocked){toast('Em cần hoàn thành tất cả các trang của phần học trước nhé.');return}
  }
  const sec=$('s'+n);if(!sec)return;
  document.querySelectorAll('.screen').forEach(s=>s.classList.remove('active'));
  sec.classList.add('active');current=n;saveProgress();
  if(n===21&&stageIsComplete(18)){state.completed.add(21);saveProgress();renderFinalSummary()}
  setBadges();updateStageNav();addBackButton(n);scrollTo({top:0,behavior:'smooth'});
  if(n===2)initVideo();if(n===6)initVideo2();if(n===10)initN1Video();
  if(n===17&&isPageComplete(17))$('t3conclusion').style.display='block';
  syncPageControls(n);
}
function show(n){if(n===1||n>=22){navigate(n);return}if(n<current){navigate(n);return}if(nextTargets[current]===n&&isPageComplete(current)){navigate(n);return}toast('Em cần hoàn thành trang hiện tại trước khi sang trang tiếp theo nhé.')}
function getActivePage(){
  const active=document.querySelector('.screen.active');
  const m=active?.id?.match(/^s(\d+)$/);
  return m?Number(m[1]):current;
}
const nextTargets={2:3,3:6,6:7,7:8,8:9,9:10,10:11,11:12,12:13,13:14,14:16,16:17,17:18,18:21};
function isPageComplete(page){
  const a=state.answers, i=state.idea;
  switch(Number(page)){
    case 2:return a.challengeVideoWatched===true;
    case 3:return !!a.challenge1 && !!String(a.challenge2||'').trim() && !!a.challenge3;
    case 6:return a.exploreVideoWatched===true;
    case 7:return !!a.n1pred;
    case 8:return !!a.n1q1;
    case 9:return !!a.n1q2;
    case 10:return a.n1videoWatched===true && !!a.n1videoq1 && !!a.n1videoq2;
    case 11:return a.knowledgeAck===true;
    case 12:return !!a.n2q1;
    case 13:return !!a.n2t2;
    case 14:return !!a.n2t3 && !!String(a.n2reason||'').trim();
    case 16:return ['Vỏ ngoài (lớp định hình)','Lớp giữ nhiệt chính (lớp cản nhiệt)','Lớp lót bên trong'].every(k=>!!state.layers[k]);
    case 17:return !!a.t3q;
    case 18:return !!i.outer && !!i.insul && !!i.close && !!String(i.reason||'').trim();
    default:return false;
  }
}
function disableNext(page){const b=$('s'+page)?.querySelector('.next-step');if(b){b.disabled=true;b.classList.remove('ready')}}
function syncPageControls(page){const sec=$('s'+page);if(!sec)return;const done=isPageComplete(page);if(done){state.completed.add(Number(page));const action=actionButton(Number(page));if(action)action.disabled=true;sec.querySelectorAll('input,textarea,select').forEach(el=>el.disabled=true);enableNext(Number(page));}else{state.completed.delete(Number(page));disableNext(Number(page));}}
function completeTo(n){
  const from=getActivePage();current=from;
  if(!document.getElementById('s'+n)){toast('Không tìm thấy trang tiếp theo.');return}
  if(nextTargets[from]!==n){toast('Em cần đi theo đúng thứ tự từng trang, không thể bỏ qua nội dung.');return}
  if(!isPageComplete(from)){state.completed.delete(from);saveProgress();disableNext(from);toast('Em chưa hoàn thành hoạt động bắt buộc của trang này. Hãy thực hiện xong rồi mới tiếp tục nhé.');return}
  state.completed.add(from);saveProgress();navigate(n);
}
function actionButton(page){
  const sec=$('s'+page);
  if(!sec)return null;
  return sec.querySelector('.continue-btn') || sec.querySelector('.action-row > .btn:not(.next-step):not(.back-btn)') || null;
}
function setActionText(page,text){const b=actionButton(page);if(b)b.textContent=text;}
function lockAction(page){const b=actionButton(page);if(b)b.disabled=true;}

function prepareNextButtons(){
  Object.entries(nextTargets).forEach(([page,target])=>{
    const sec=$('s'+page);if(!sec||sec.querySelector('.next-step'))return;
    const buttons=[...sec.querySelectorAll('button.btn:not(.back-btn)')];if(!buttons.length)return;
    const action=buttons[buttons.length-1];if(!action.dataset.originalText)action.dataset.originalText=action.textContent;const row=document.createElement('div');row.className='action-row';action.parentNode.insertBefore(row,action);row.appendChild(action);
    const next=document.createElement('button');next.type='button';next.className='btn next-step';next.textContent='Tiếp tục ›';next.dataset.target=target;next.disabled=true;next.onclick=()=>completeTo(target);row.appendChild(next);
  });
  Object.keys(nextTargets).forEach(p=>syncPageControls(Number(p)));
}
function enableNext(page,label){if(!isPageComplete(page))return;const b=$('s'+page)?.querySelector('.next-step');if(!b)return;b.disabled=false;b.classList.add('ready');if(label)b.textContent=label;}
function resetLessonUI(){
  document.querySelectorAll('.screen input,.screen textarea,.screen select').forEach(el=>{el.disabled=false;if(el.type==='radio'||el.type==='checkbox')el.checked=false;else if(!el.readOnly)el.value='';});
  document.querySelectorAll('.feedback').forEach(el=>el.innerHTML='');
  if($('challengeConclusion'))$('challengeConclusion').style.display='none';if($('t3conclusion'))$('t3conclusion').style.display='none';
  if($('layerDetail'))$('layerDetail').textContent='Hãy chọn cả 3 lớp.';
  document.querySelectorAll('.layer').forEach(el=>el.classList.remove('active'));
  Object.keys(nextTargets).forEach(p=>{const sec=$('s'+p);if(!sec)return;const next=sec.querySelector('.next-step');if(next){next.disabled=true;next.classList.remove('ready');next.textContent='Tiếp tục ›'}const action=actionButton(Number(p));if(action){action.disabled=false;if(action.dataset.originalText)action.textContent=action.dataset.originalText;}});
  ['videoNext','video2next','layerNext'].forEach(id=>{const b=$(id);if(b)b.disabled=true;});
}
function start(){const n=$('studentName').value.trim(),cl=$('studentClass').value.trim();if(!n){toast('Em hãy nhập tên học sinh.');return}if(!cl){toast('Em hãy nhập lớp của mình.');return}state.name=n;state.studentClass=cl;state.completed=new Set([1]);state.answers={};state.idea={};state.layers={};currentAttemptId=makeAttemptId();seenLayers=new Set();resetLessonUI();saveProgress();setBadges();navigate(22);if(fbReady){if(fbAuth.currentUser?.isAnonymous){studentUid=fbAuth.currentUser.uid;syncCloudProgress()}else fbAuth.signInAnonymously().then(c=>{studentUid=c.user.uid;syncCloudProgress()}).catch(e=>console.warn(e))}}
function initVideo(){const v=$('video1'),b=$('videoNext');if(!v||!b)return;v.pause();try{v.currentTime=0}catch(e){}if(!v.dataset.ready){v.dataset.ready='1';v.addEventListener('ended',()=>{state.answers.challengeVideoWatched=true;state.completed.add(2);saveProgress();b.disabled=true;b.textContent='✓ Đã xem hết video';enableNext(2);toast('Video đã kết thúc. Em có thể bấm Tiếp tục.')});v.addEventListener('error',()=>{b.disabled=true;b.textContent='Không tải được video';toast('Video chưa tải được. Kiểm tra file video1.mp4 nằm cùng cấp với index.html trong GitHub.')});}v.load();if(state.completed.has(2)){b.disabled=true;b.textContent='✓ Đã xem hết video';enableNext(2)}else{b.disabled=true;b.textContent='Xem hết video để tiếp tục'}}
function initVideo2(){const v=$('video2'),b=$('video2next');if(!v||!b)return;v.pause();try{v.currentTime=0}catch(e){}if(!v.dataset.ready){v.dataset.ready='1';v.addEventListener('ended',()=>{state.answers.exploreVideoWatched=true;state.completed.add(6);saveProgress();b.disabled=true;b.textContent='✓ Đã xem hết video';enableNext(6);$('video2fb').innerHTML='<span class="ok">✓ Đã xem xong video 2.</span> Em có thể bấm Tiếp tục.'});v.addEventListener('error',()=>{b.disabled=true;b.textContent='Không tải được video';$('video2fb').innerHTML='<span class="bad">✗ Không tải được video 2.</span> Kiểm tra file video2.mp4 nằm cùng cấp với index.html trong GitHub.'});}v.load();if(state.completed.has(6)){b.disabled=true;b.textContent='✓ Đã xem hết video';enableNext(6)}else{b.disabled=true;b.textContent='Xem video để mở Nhiệm vụ 1'}}

function recordChallengeAll(){const r1=document.querySelector('input[name=ch1]:checked'),r3=document.querySelector('input[name=ch3]:checked'),v2=$('ch2').value.trim();if(!r1||!v2||!r3){toast('Em hãy trả lời đủ 3 câu hỏi trước nhé.');return}state.answers.challenge1=r1.value;state.answers.challenge2=v2;state.answers.challenge3=r3.value;const ok1=r1.value==='Sữa ấm đã nguội đi sau một thời gian',ok3=r3.value==='Một chiếc túi/hộp giữ nhiệt mini';$('challengeConclusion').innerHTML='<p><b>'+(ok1&&ok3?'Các em đã xác định được vấn đề mà Lan gặp phải rồi!':'Em đã ghi nhận câu trả lời. Hãy đọc lại phần kiến thức để hiểu rõ hơn nhé!')+'</b></p><p>Vậy Lan và Minh sẽ làm gì để giúp chai sữa giữ ấm được lâu hơn?</p><p>Hãy cùng xem hai bạn đến gặp cô giáo và nhận thử thách tiếp theo nhé!</p>';state.completed.add(3);saveProgress();document.querySelectorAll('#s3 input').forEach(i=>i.disabled=true);$('challengeConclusion').style.display='block';$('challengeBtn').textContent='✓ Đã ghi nhận';$('challengeBtn').disabled=true;enableNext(3)}
function saveN1Pred(){const r=document.querySelector('input[name=n1pred]:checked');if(!r){toast('Em hãy chọn một dự đoán.');return}state.answers.n1pred=r.value;$('n1predfb').innerHTML='<span class="ok">✓ Đã ghi nhận dự đoán.</span> <span>Hãy tiếp tục khám phá để kiểm chứng dự đoán của em nhé!</span>';document.querySelectorAll('input[name=n1pred]').forEach(i=>i.disabled=true);state.completed.add(7);saveProgress();setActionText(7,'✓ Đã ghi nhận dự đoán');lockAction(7);enableNext(7)}
function checkN1Q1(){const r=document.querySelector('input[name=n1q1]:checked');if(!r){toast('Em hãy chọn một phương án.');return}state.answers.n1q1=r.value;const f={A:'<span class="bad">Chưa đúng!</span> Em cần đặt các thìa vào cùng một nguồn nước ấm để kết quả công bằng nhé!',B:'<span class="ok">Chính xác!</span> Đặt cả ba thìa vào cùng một cốc nước ấm để so sánh.',C:'<span class="bad">Chưa đúng!</span> Cần nhiều hơn một chiếc thìa mới so sánh được khả năng dẫn nhiệt.'};['A','B','C'].forEach(x=>$('n1q1'+x).innerHTML=x===r.value?f[x]:'');document.querySelectorAll('input[name=n1q1]').forEach(i=>i.disabled=true);state.completed.add(8);saveProgress();setActionText(8,r.value==='B'?'✓ Đã kiểm tra – đáp án đúng':'✓ Đã ghi nhận – hãy xem phần giải thích');lockAction(8);enableNext(8)}
function checkN1Q2(){const r=document.querySelector('input[name=n1q2]:checked');if(!r){toast('Em hãy chọn một phương án.');return}state.answers.n1q2=r.value;const f={A:'<span class="ok">Rất tốt!</span> Giữ các điều kiện giống nhau giúp kết quả so sánh chính xác hơn.',B:'<span class="bad">Chưa đúng!</span> Các thìa cần có kích thước gần giống nhau và thời gian quan sát bằng nhau nhé!',C:'<span class="bad">Chưa đúng!</span> Nhiệt độ nước cần giống nhau để kết quả so sánh công bằng.'};['A','B','C'].forEach(x=>$('n1q2'+x).innerHTML=x===r.value?f[x]:'');document.querySelectorAll('input[name=n1q2]').forEach(i=>i.disabled=true);state.completed.add(9);saveProgress();setActionText(9,r.value==='A'?'✓ Đã kiểm tra – đáp án đúng':'✓ Đã ghi nhận – hãy xem phần giải thích');lockAction(9);enableNext(9)}
function initN1Video(){const v=$('n1video');if(!v)return;v.pause();try{v.currentTime=0}catch(e){}if(!v.dataset.ready){v.dataset.ready='1';v.addEventListener('ended',()=>{state.answers.n1videoWatched=true;saveProgress();toast('Video đã kết thúc. Em hãy trả lời hai câu hỏi bên dưới nhé.')});v.addEventListener('error',()=>toast('Không tải được video thí nghiệm.'));}v.load()}
function checkN1Video(){if(!$('n1video')?.ended){toast('Em hãy xem hết video thí nghiệm trước khi trả lời nhé.');return}const r1=document.querySelector('input[name=n1videoq1]:checked'),r2=document.querySelector('input[name=n1videoq2]:checked');if(!r1||!r2){toast('Hãy trả lời đủ 2 câu hỏi.');return}state.answers.n1videoq1=r1.value;state.answers.n1videoq2=r2.value;const ok1=r1.value==='Thìa kim loại',ok2=r2.value==='A';$('n1videoq1fb').innerHTML=ok1?'<span class="ok">✓ Chính xác!</span>':'<span class="bad">Chưa đúng!</span> Hãy chú ý lớp sáp trên cán thìa nào mềm hoặc nóng chảy trước.';['A','B','C'].forEach(x=>$('n1videoq2'+x).innerHTML=x===r2.value?(x==='A'?'<span class="ok">Chính xác!</span> Quan sát sự thay đổi của lớp sáp trên cán thìa để biết thìa nào dẫn nhiệt tốt hơn.':'<span class="bad">Chưa đúng!</span> Hãy chú ý đến sự thay đổi của lớp sáp trên đầu thìa.'):'');document.querySelectorAll('input[name=n1videoq1],input[name=n1videoq2]').forEach(i=>i.disabled=true);state.completed.add(10);saveProgress();setActionText(10,ok1&&ok2?'✓ Đã kiểm tra – đáp án đúng':'✓ Đã ghi nhận – hãy xem phần giải thích');lockAction(10);enableNext(10)}
function finishN1Knowledge(){if(!$('knowledgeAck')?.checked){toast('Em hãy đọc nội dung và tích xác nhận đã ghi nhớ nhé.');return}state.answers.knowledgeAck=true;state.completed.add(11);saveProgress();setActionText(11,'✓ Đã ghi nhận');lockAction(11);enableNext(11)}
function checkN2T2(){const r=document.querySelector('input[name=n2t2]:checked');if(!r){toast('Em hãy chọn một đáp án.');return}state.answers.n2t2=r.value;const msgs={1:'<span class="bad">Thử suy nghĩ lại nhé!</span> Len dẫn nhiệt kém nên giúp hạn chế nhiệt từ cơ thể truyền ra môi trường lạnh, góp phần giữ ấm cho cơ thể.',2:'<span class="ok">Chính xác!</span> Len là vật liệu dẫn nhiệt kém, giúp hạn chế nhiệt từ cơ thể truyền ra môi trường bên ngoài, nhờ đó cơ thể giữ ấm tốt hơn.',3:'<span class="bad">Cùng tìm hiểu nhé!</span> Len dẫn nhiệt kém nên giúp hạn chế nhiệt từ cơ thể truyền ra môi trường lạnh, góp phần giữ ấm cho cơ thể.'};$('n2t2_'+r.value).innerHTML=msgs[r.value];document.querySelectorAll('input[name=n2t2]').forEach(i=>i.disabled=true);state.completed.add(13);saveProgress();setActionText(13,r.value==='2'?'✓ Đã kiểm tra – đáp án đúng':'✓ Đã ghi nhận – hãy xem phần giải thích');lockAction(13);enableNext(13)}
function checkN2Q1(){const r=document.querySelector('input[name=n2q1]:checked');if(!r){toast('Em hãy chọn một phương án.');return}state.answers.n2q1=r.value;const fb=$('n2q1fb');fb.innerHTML=r.value==='A'?'<span class="ok">✓ Chính xác!</span> Nhựa và gỗ dẫn nhiệt kém hơn kim loại nên giúp hạn chế nhiệt truyền đến tay.':'<span class="bad">Chưa đúng.</span> Hãy nhớ: vật dẫn nhiệt kém truyền nhiệt chậm hơn.';document.querySelectorAll('input[name=n2q1]').forEach(i=>i.disabled=true);state.completed.add(12);saveProgress();setActionText(12,r.value==='A'?'✓ Đã kiểm tra – đáp án đúng':'✓ Đã ghi nhận – hãy xem phần giải thích');lockAction(12);enableNext(12)}
function checkN2T3(){toast('Trang này cần chọn vật liệu đúng và viết phần giải thích trước khi hoàn thành.')}
function finishN2Combined(){const r=document.querySelector('input[name=n2t3]:checked');if(!r){toast('Em hãy chọn vật liệu phù hợp.');return}const v=$('n2reason').value.trim();if(!v){toast('Em hãy giải thích ngắn gọn 1–2 câu nhé.');return}state.answers.n2t3=r.value;state.answers.n2reason=v;$('n2t3fb').innerHTML=r.value==='3'?'<span class="ok">✓ Chính xác!</span> Đây là các vật liệu dẫn nhiệt kém, giúp làm chậm quá trình truyền nhiệt.':'<span class="bad">Chưa phù hợp.</span> Kim loại dẫn nhiệt tốt nên không phải lựa chọn chính để giữ nhiệt.';state.completed.add(14);saveProgress();document.querySelectorAll('input[name=n2t3]').forEach(i=>i.disabled=true);$('n2reason').disabled=true;setActionText(14,r.value==='Bông, xốp và vải len'?'✓ Đã ghi nhận câu trả lời':'✓ Đã ghi nhận – hãy xem phần giải thích');lockAction(14);enableNext(14)}
function recordChallenge(k,next){toast('Hãy hoàn thành đầy đủ cả 3 câu hỏi của trang Thử thách rồi ghi nhận cùng lúc nhé.')}
function savePred(name,next,fb){toast('Hãy dùng nút ghi nhận dự đoán của đúng trang hiện tại nhé.')}
function quiz(name,ans,fb,next){
  const r=document.querySelector('input[name='+name+']:checked');
  if(!r){toast('Hãy chọn một đáp án.');return}
  const ok=r.value===ans;
  state.answers[name]=r.value;
  if(ok){
    $(fb).innerHTML='<span class="ok">✓ Chính xác!</span><div class="explain">'+explain(name,true)+'</div>';
    document.querySelectorAll('input[name='+name+']').forEach(i=>i.disabled=true);
    state.completed.add(current); saveProgress();
    if(name==='t3q')$('t3conclusion').style.display='block';
    setActionText(current,'✓ Đã kiểm tra – đáp án đúng');lockAction(current);
    enableNext(current,'Tiếp tục ›');
  }else{
    $(fb).innerHTML='<span class="bad">✗ Chưa chính xác.</span> Em hãy đọc phần giải thích để ghi nhớ kiến thức.<div class="explain">'+explain(name,false)+'</div>';
    document.querySelectorAll('input[name='+name+']').forEach(i=>i.disabled=true);
    state.completed.add(current); saveProgress();
    setActionText(current,'✓ Đã ghi nhận – hãy xem phần giải thích'); lockAction(current); enableNext(current,'Tiếp tục ›');
  }
}
function explain(name,ok){if(name==='t3q')return 'Vỏ ngoài giúp định hình; xốp hoặc bông làm chậm truyền nhiệt; giấy bạc hỗ trợ ở lớp lót.';return ''}
function t1CompareChanged(){}
function t1Set(){}
function t1Start(){}
function t1Pause(){}
function t1Reset(){}
function t2Run(){}
const mats=[];let picked=null;
function renderMaterials(){}
function placeMaterial(){}
function returnMaterial(){}
function checkClass(){}
let seenLayers=new Set();function showLayer(el,title,role,materials){seenLayers.add(title);state.layers[title]={vai_tro:role,vat_lieu_goi_y:materials};saveProgress();document.querySelectorAll('.layer').forEach(x=>x.classList.remove('active'));el.classList.add('active');$('layerDetail').innerHTML='<b>'+title+'</b><br>'+role+'<br><b>Vật liệu gợi ý:</b> '+materials+(title.includes('Lớp lót')?'<br><span class="warning">💡 Giấy bạc làm lớp lót bên trong, giúp phản xạ một phần nhiệt và hỗ trợ hạn chế trao đổi nhiệt.</span>':'');if(seenLayers.size===3){state.completed.add(16);saveProgress();$('layerNext').textContent='✓ Đã khám phá đủ 3 lớp';enableNext(16)}}
function renderFinalSummary(){if($('finalOuter'))$('finalOuter').textContent=state.idea.outer||'';if($('finalInsul'))$('finalInsul').textContent=state.idea.insul||'';if($('finalClose'))$('finalClose').textContent=state.idea.close||'';if($('finalReason'))$('finalReason').textContent=state.idea.reason||'';}
function finishIdea(){const o=document.querySelector('input[name=outer]:checked'),i=document.querySelector('input[name=insul]:checked'),c=document.querySelector('input[name=close]:checked'),r=$('reason').value.trim();if(!o||!i||!c){toast('Em hãy chọn đủ vỏ ngoài, lớp giữ nhiệt và cách đóng – mở.');return}if(!r){toast('Em hãy viết 1–2 câu giải thích cho ý tưởng.');return}state.idea.outer=o.value;state.idea.insul=i.value;state.idea.close=c.value;state.idea.reason=r;document.querySelectorAll('input[name=outer],input[name=insul],input[name=close]').forEach(x=>x.disabled=true);$('reason').disabled=true;state.completed.add(18);saveProgress();renderFinalSummary();setActionText(18,'✓ Đã ghi nhận ý tưởng');lockAction(18);enableNext(18);}

const reviewSets=[
[
{q:'Câu 1: Nhiệt có thể truyền theo những cách nào dưới đây? Em hãy chọn 2 đáp án đúng.',multi:true,opts:['Từ vật này sang vật khác.','Từ phần này sang phần khác của một vật.','Từ vật lạnh sang vật nóng.','Chỉ truyền qua không khí.'],ans:['A','B'],fb:{A:'Em đã nhận biết được nhiệt truyền giữa các vật, nhưng còn bỏ sót trường hợp nhiệt truyền trong cùng một vật.',B:'Em đã nhận biết được nhiệt truyền trong một vật, nhưng cần nhớ nhiệt còn có thể truyền giữa các vật.',C:'Chưa chính xác! Nhiệt truyền từ vật có nhiệt độ cao hơn sang vật có nhiệt độ thấp hơn. Nhiệt cũng có thể truyền qua các vật rắn như thìa kim loại.',D:'Chưa chính xác! Nhiệt truyền từ vật có nhiệt độ cao hơn sang vật có nhiệt độ thấp hơn. Nhiệt cũng có thể truyền qua các vật rắn như thìa kim loại.'},correct:'A,B. Giỏi quá! Nhiệt truyền được từ vật này sang vật khác và từ phần này sang phần khác của một vật.'},
{q:'Câu 2: Chọn phát biểu KHÔNG đúng về khả năng dẫn nhiệt của các vật liệu.',opts:['Đồng dẫn nhiệt tốt.','Thuỷ tinh dẫn nhiệt kém.','Không khí dẫn nhiệt kém.','Len dẫn nhiệt tốt.'],ans:'D',fb:{A:'Phát biểu này đúng vì đồng là kim loại nên dẫn nhiệt tốt. Em hãy tìm phát biểu sai nhé!',B:'Phát biểu này đúng vì thuỷ tinh dẫn nhiệt kém. Em hãy tìm phát biểu sai nhé!',C:'Phát biểu này đúng vì không khí dẫn nhiệt kém. Em hãy tìm phát biểu sai nhé!',D:'Đúng rồi! Len dẫn nhiệt kém, nên áo len giúp em giữ ấm.'}},
{q:'Câu 3: Bình giữ nhiệt có tác dụng chính là gì?',opts:['Hạn chế nhiệt truyền từ bên trong ra ngoài và từ bên ngoài vào trong.','Làm nước nguội nhanh hơn.','Làm nước nóng thêm lên.','Làm nhiệt truyền nhanh hơn giữa nước và môi trường bên ngoài.'],ans:'A',fb:{A:'Chính xác! Bình giữ nhiệt giúp hạn chế nhiệt truyền giữa nước bên trong và môi trường bên ngoài, nhờ đó nước nóng hoặc lạnh được giữ lâu hơn.',B:'Chưa đúng! Bình giữ nhiệt có tác dụng làm nước nguội chậm hơn, vì sử dụng các vật liệu dẫn nhiệt kém để giữ nhiệt.',C:'Chưa đúng! Bình giữ nhiệt không tạo thêm nhiệt mà chỉ giúp hạn chế nhiệt truyền ra ngoài hoặc vào bên trong bình.',D:'Chưa đúng! Bình giữ nhiệt giúp hạn chế nhiệt truyền giữa nước và môi trường bên ngoài.'}},
{q:'Câu 4: Em cầm một cốc nước nóng bằng hai tay và cảm thấy tay ấm lên. Nhiệt đã truyền từ đâu sang đâu?',opts:['Từ tay em sang cốc nước.','Từ cốc nước nóng sang tay em.','Không có nhiệt nào truyền đi.','Từ không khí xung quanh sang tay em.'],ans:'B',fb:{A:'Chưa đúng! Tay em ấm lên, nghĩa là nhiệt chạy vào tay chứ không đi ra khỏi tay.',B:'Giỏi quá! Nhiệt truyền từ vật nóng hơn (cốc nước) sang vật lạnh hơn (tay em).',C:'Chưa đúng! Tay thấy ấm lên chính là dấu hiệu có nhiệt đã truyền sang.',D:'Chưa đúng! Không khí không nóng bằng cốc nước, nên nhiệt đến từ cốc nước.'}},
{q:'Câu 5: Hai chiếc cốc có hình dạng và kích thước giống nhau, cùng đựng một lượng nước nóng có nhiệt độ như nhau. Một cốc làm bằng kim loại, một cốc làm bằng nhựa. Khi chạm nhẹ vào bên ngoài hai chiếc cốc, em cảm thấy cốc kim loại nóng hơn. Vì sao?',opts:['Kim loại dẫn nhiệt kém hơn nhựa.','Kim loại tự sinh thêm nhiệt.','Kim loại có khối lượng lớn hơn.','Kim loại dẫn nhiệt tốt hơn nhựa.'],ans:'D',fb:{A:'Chưa đúng! Kim loại dẫn nhiệt tốt nên nhiệt truyền nhanh chứ không chậm.',B:'Chưa đúng! Kim loại không tự sinh ra nhiệt.',C:'Chưa đúng! Kim loại nặng hay nhẹ không làm cốc nóng hơn.',D:'Chính xác! Kim loại dẫn nhiệt tốt nên nhiệt từ nước nóng truyền ra tay rất nhanh.'}},
{q:'Câu 6: Nhóm An muốn tìm hiểu xem vật liệu nào giúp giữ nước nóng lâu hơn. Nhóm chuẩn bị hai chiếc hộp có cấu tạo giống nhau, chỉ khác vật liệu làm lớp lót bên trong. Để kết quả thử nghiệm đảm bảo tính công bằng, nhóm cần thực hiện như thế nào?',opts:['Cho lượng nước khác nhau vào mỗi hộp.','Đo nhiệt độ hai hộp ở lúc khác nhau.','Cho nước cùng lượng, cùng nhiệt độ.','Mở nắp một hộp, đậy nắp hộp kia.'],ans:'C',fb:{A:'Chưa đúng! Lượng nước khác nhau thì không so sánh công bằng được.',B:'Chưa đúng! Cần đo ở cùng một thời điểm mới so sánh công bằng.',C:'Chính xác! Cùng lượng nước và cùng nhiệt độ ban đầu thì kết quả mới đáng tin cậy.',D:'Chưa đúng! Hai hộp phải cùng điều kiện, chỉ khác vật liệu làm hộp.'}},
{q:'Câu 7: Vì sao về mùa lạnh, khi chạm tay vào lan can bằng thép, em cảm thấy lạnh hơn khi chạm vào lan can bằng gỗ. Biết rằng hai lan can có nhiệt độ ban đầu như nhau. Vì sao có hiện tượng này?',opts:['Vì thép dẫn nhiệt tốt hơn gỗ.','Vì thép dẫn nhiệt kém hơn gỗ.','Vì không khí ở gần lan can bằng thép lạnh hơn.','Vì không khí ở gần lan can bằng gỗ lạnh hơn.'],ans:'A',fb:{A:'Đúng rồi! Thép dẫn nhiệt tốt nên lấy nhiệt từ tay em nhanh hơn, tay thấy lạnh hơn.',B:'Chưa đúng! Thép là kim loại nên dẫn nhiệt tốt, không phải kém.',C:'Chưa đúng! Hai lan can cùng ở ngoài trời nên không khí xung quanh lạnh như nhau.',D:'Chưa đúng! Không khí ở hai nơi gần như giống nhau, nên đây không phải nguyên nhân.'}},
{q:'Câu 8: Khi muốn cầm một chiếc nồi nóng, em nên sử dụng vật dụng nào?',opts:['Một chiếc thìa kim loại.','Một miếng lót nồi bằng bông.','Một chiếc đũa kim loại.','Một tấm nhôm gập lại.'],ans:'B',fb:{A:'Chưa đúng! Kim loại dẫn nhiệt tốt nên nhiệt sẽ truyền nhanh sang tay.',B:'Chính xác! Bông dẫn nhiệt kém nên hạn chế nhiệt truyền đến tay em.',C:'Chưa đúng! Đũa kim loại dẫn nhiệt tốt nên không bảo vệ được tay.',D:'Chưa đúng! Nhôm dẫn nhiệt tốt nên tay em vẫn bị nóng rất nhanh.'}},
{q:'Câu 9: Tay cầm của chiếc chảo đang nấu thường làm bằng ........ để tay em không bị nóng.',fill:true,ans:['nhựa'],fb:{ok:'Đúng rồi! Nhựa dẫn nhiệt kém nên nhiệt lên tay cầm rất chậm.',bad:'Chưa đúng! Nhôm / sắt / đồng là kim loại, dẫn nhiệt tốt nên tay cầm sẽ nóng nhanh.'}},
{q:'Câu 10: Nhóm Bình làm một chiếc hộp giữ nhiệt. Sau 30 phút, nhóm đo được nhiệt độ nước giảm nhiều hơn so với dự kiến. Nhóm nên làm gì để cải thiện sản phẩm?',opts:['Giữ nguyên sản phẩm, không kiểm tra.','Kiểm tra nguyên nhân, sửa lại và thử nghiệm.','Bỏ qua kết quả của lần thử nghiệm.','Đổi sang đề tài khác để làm ngay.'],ans:'B',fb:{A:'Chưa đúng! Sản phẩm chưa đạt thì cần kiểm tra và cải thiện.',B:'Rất tốt! Sửa lại và thử nghiệm lại giúp sản phẩm ngày càng hoàn thiện hơn.',C:'Chưa đúng! Kết quả thử nghiệm cho nhóm biết cần thay đổi điều gì.',D:'Chưa đúng! Bỏ dở đề tài thì sản phẩm sẽ không được cải thiện.'}}
],
[
{q:'Câu 1: Nhóm vật liệu nào dưới đây đều dẫn nhiệt kém?',opts:['Vàng, bạc, nhựa.','Sắt, bông, xốp.','Gỗ, bông, len.','Nhôm, gỗ, len.'],ans:'C',fb:{A:'Chưa đúng! Vàng, bạc là kim loại nên dẫn nhiệt tốt.',B:'Chưa đúng! Sắt là kim loại nên dẫn nhiệt tốt.',C:'Giỏi quá! Gỗ, bông, len đều dẫn nhiệt kém.',D:'Chưa đúng! Nhôm là kim loại nên dẫn nhiệt tốt.'}},
{q:'Câu 2: Sự dẫn nhiệt chỉ có thể xảy ra giữa hai vật rắn khi nào?',opts:['Hai vật có khối lượng khác nhau.','Hai vật có nhiệt độ khác nhau, tiếp xúc nhau.','Hai vật có nhiệt độ khác nhau.','Hai vật có khối lượng khác nhau, tiếp xúc nhau.'],ans:'B',fb:{A:'Chưa đúng! Nặng hay nhẹ không làm nhiệt truyền đi.',B:'Chính xác! Hai vật nóng lạnh khác nhau và chạm vào nhau thì nhiệt truyền từ vật nóng sang vật lạnh.',C:'Chưa đúng! Hai vật nóng lạnh khác nhau là chưa đủ, các vật còn phải tiếp xúc vào nhau.',D:'Chưa đúng! Tiếp xúc nhau là đúng, nhưng nặng nhẹ không làm nhiệt truyền đi. Hai vật phải nóng lạnh khác nhau.'}},
{q:'Câu 3: Chọn 2 đồ vật làm bằng vật dẫn nhiệt tốt.',multi:true,opts:['Chiếc thìa nhôm.','Chiếc cốc nhựa.','Chiếc nồi sắt.','Chiếc khăn len.'],ans:['A','C'],fb:{A:'Nhôm và sắt là kim loại nên dẫn nhiệt tốt.',B:'',C:'Nhôm và sắt là kim loại nên dẫn nhiệt tốt.',D:''},correct:'Chọn A hoặc C: Đúng rồi! Nhôm và sắt là kim loại nên dẫn nhiệt tốt.'},
{q:'Câu 4: Có ba cốc được đặt trong cùng một phòng: Cốc A đựng nước ấm. Cốc B đựng nước ở nhiệt độ phòng. Cốc C đựng nước và một số viên đá đang tan. Cốc nào có nhiệt độ thấp nhất?',opts:['Cốc A.','Cốc B.','Cốc C.','Ba cốc có nhiệt độ như nhau.'],ans:'C',fb:{A:'Chưa chính xác! Nước ấm có nhiệt độ cao nhất trong 3 cốc.',B:'Chưa chính xác! Nước nóng có nhiệt độ cao, không phải thấp nhất.',C:'Đúng rồi! Nước đá lạnh nhất trong ba cốc.',D:'Chưa chính xác! Ta so sánh được: nước đá lạnh hơn cả nước nguội và nước nóng.'}},
{q:'Câu 5: Nam nhúng một đầu thanh sắt vào cốc nước nóng. Một lúc sau, đầu còn lại của thanh sắt cũng nóng lên. Điều này cho thấy gì?',opts:['Sắt tự sinh ra nhiệt.','Nhiệt truyền dọc theo thanh sắt.','Nước nóng làm sắt nặng hơn.','Nhiệt đi từ đầu lạnh sang đầu nóng.'],ans:'B',fb:{A:'Sắt không tự sinh ra nhiệt. Nhiệt đến từ nước nóng.',B:'Đúng rồi! Nhiệt từ nước nóng truyền dọc theo thanh sắt sang đầu kia.',C:'Nước nóng không làm sắt nặng hơn. Đầu kia nóng lên là do nhiệt truyền đến.',D:'Nhiệt truyền từ chỗ nóng (đầu nhúng nước) sang chỗ lạnh hơn (đầu còn lại).'}},
{q:'Câu 6: Em muốn biết chính xác nhiệt độ của cốc nước nóng. Em nên làm thế nào?',opts:['Sờ tay vào nước.','Dùng nhiệt kế đo.','Nhìn hơi bốc lên.','Nhìn màu của nước.'],ans:'B',fb:{A:'Tay chỉ cảm nhận được nóng hay lạnh, không biết chính xác, lại dễ bị bỏng.',B:'Đúng rồi! Nhiệt kế cho biết chính xác nhiệt độ của nước.',C:'Hơi bốc lên chỉ cho biết nước khá nóng, chưa biết chính xác bao nhiêu độ.',D:'Màu nước không thay đổi theo nhiệt độ nên không cho em biết gì.'}},
{q:'Câu 7: Một gia đình muốn hạn chế nhiệt từ ánh nắng truyền qua mái nhà vào những ngày nắng nóng. Trong các vật liệu sau, vật liệu nào phù hợp nhất để làm lớp cách nhiệt phía dưới mái nhà?',opts:['Tấm đồng.','Tấm nhôm.','Tấm xốp cách nhiệt.','Tấm sắt.'],ans:'C',fb:{A:'Chưa đúng! Đồng dẫn nhiệt tốt nên không phù hợp để hạn chế nhiệt truyền qua mái nhà.',B:'Chưa đúng! Nhôm là kim loại dẫn nhiệt tốt nên không phù hợp để hạn chế nhiệt truyền qua mái nhà.',C:'Chính xác! Xốp dẫn nhiệt kém, giúp hạn chế nhiệt truyền từ bên ngoài vào nhà.',D:'Chưa đúng! Sắt dẫn nhiệt tốt hơn xốp nên không phải lựa chọn phù hợp nhất.'}},
{q:'Câu 8: Mẹ đang ủi quần áo. Mặt đế của bàn ủi cần truyền nhiệt nhanh sang quần áo. Mặt đế bàn ủi nên làm bằng vật liệu nào?',opts:['Tấm gỗ.','Tấm nhựa.','Tấm cao su.','Tấm nhôm.'],ans:'D',fb:{A:'Chưa đúng! Gỗ dẫn nhiệt kém nên nhiệt truyền sang quần áo rất chậm.',B:'Chưa đúng! Nhựa dẫn nhiệt kém và dễ bị chảy khi nóng.',C:'Chưa đúng! Cao su dẫn nhiệt kém nên quần áo khó được làm phẳng.',D:'Chính xác! Nhôm dẫn nhiệt tốt nên nhiệt truyền nhanh sang quần áo.'}},
{q:'Câu 9: Khi vận chuyển kem trong những ngày nắng nóng, người bán thường đặt hộp kem vào thùng làm bằng vật liệu............. Vì vật liệu này dẫn nhiệt ............, giúp hạn chế nhiệt từ môi trường bên ngoài truyền vào hộp kem.',fill:true,ans:['xốp','kém'],fb:{ok:'Xốp – kém: Chính xác! Xốp dẫn nhiệt kém nên hạn chế nhiệt từ bên ngoài truyền vào hộp kem, giúp kem lâu tan hơn.',bad:'Chưa đúng! Hãy xem lại vật liệu và khả năng dẫn nhiệt của vật liệu đó.',combos:{'xốp|tốt':'Xốp – tốt: Chưa đúng! Xốp có khả năng dẫn nhiệt kém, không phải dẫn nhiệt tốt.','nhôm|tốt':'Nhôm – tốt: Chưa đúng! Nhôm dẫn nhiệt tốt nên nhiệt từ môi trường bên ngoài có thể truyền vào hộp kem nhanh hơn.','nhôm|kém':'Nhôm – kém: Chưa đúng! Nhôm là kim loại có khả năng dẫn nhiệt tốt, không phải dẫn nhiệt kém.'}}},
{q:'Câu 10: Bạn Việt muốn làm một chiếc hộp giúp giữ thức ăn nóng lâu hơn khi mang đi dã ngoại. Minh dự định sử dụng một số vật liệu để lót bên ngoài hộp đựng thức ăn. Em hãy giúp Việt chọn hai vật liệu phù hợp để giúp giữ thức ăn nóng lâu hơn nhé.',multi:true,opts:['Tấm sắt mỏng.','Mút xốp.','Tấm đồng mỏng.','Len (vải len dày).'],ans:['B','D'],fb:{A:'Chưa đúng! Sắt là kim loại dẫn nhiệt tốt, nhiệt từ thức ăn sẽ truyền ra ngoài rất nhanh.',B:'',C:'Chưa đúng! Đồng là kim loại dẫn nhiệt rất tốt, nhiệt từ thức ăn sẽ truyền ra ngoài nhanh nên không giữ nóng được.',D:''},correct:'Chọn đúng B và D: Chính xác! Mút xốp và len dẫn nhiệt kém nên nhiệt từ thức ăn khó truyền ra ngoài, giúp thức ăn nóng lâu hơn.'}
]
];
let activeQuizSet=0;
const reviewAnswered=[new Set(),new Set()];
function showReviewParts(){ $('reviewHome').style.display='none';$('reviewParts').style.display='block';$('reviewQuiz').style.display='none'; }
function backReviewHome(){ $('reviewHome').style.display='block';$('reviewParts').style.display='none';$('reviewQuiz').style.display='none'; }
function backReviewParts(){ $('reviewHome').style.display='none';$('reviewParts').style.display='block';$('reviewQuiz').style.display='none'; }
function showQuizSet(n){activeQuizSet=n;$('reviewHome').style.display='none';$('reviewParts').style.display='none';$('reviewQuiz').style.display='block';renderReviewQuestion()}
function renderReviewQuestion(){
 const box=$('quizContainer'),set=reviewSets[activeQuizSet];let html='';
 set.forEach((q,idx)=>{
  html+='<div class="question quiz-question" id="quizQ'+idx+'"><p><b>'+q.q+'</b></p>';
  if(q.fill){
   if(activeQuizSet===0){html+='<label>Chọn từ: <select id="fill'+idx+'_0"><option value="">-- Chọn từ --</option><option>nhôm</option><option>nhựa</option><option>sắt</option><option>đồng</option></select></label>'}
   else{html+='<p>Chọn từ thích hợp: nhôm – xốp – kém – mạnh</p><label>Vật liệu: <select id="fill'+idx+'_0"><option value="">-- Chọn --</option><option>nhôm</option><option>xốp</option></select></label> <label>Khả năng dẫn nhiệt: <select id="fill'+idx+'_1"><option value="">-- Chọn --</option><option>kém</option><option>mạnh</option></select></label>'}
  }else{
   q.opts.forEach((o,i)=>{const key=String.fromCharCode(65+i);html+='<label class="option"><input type="'+(q.multi?'checkbox':'radio')+'" name="reviewAnswer'+idx+'" value="'+key+'"> '+key+'. '+o+'</label>'})
  }
  html+='<button class="btn small" type="button" onclick="quizCheck('+idx+')">Kiểm tra câu trả lời</button><div class="feedback" id="quizFeedback'+idx+'" aria-live="polite"></div></div>';
 });
 box.innerHTML=html;
 $('reviewFinish').style.display=reviewAnswered[activeQuizSet].size===10?'block':'none';
}
function quizCheck(index){
 const q=reviewSets[activeQuizSet][index],fb=$('quizFeedback'+index);let selected=[];
 if(q.fill){selected=[$('fill'+index+'_0')?.value||''];if(activeQuizSet===1)selected.push($('fill'+index+'_1')?.value||'')}
 else selected=[...document.querySelectorAll('input[name="reviewAnswer'+index+'"]:checked')].map(x=>x.value);
 if(!selected.length||selected.some(x=>!x)){fb.innerHTML='<span class="bad">Em hãy chọn/điền đủ đáp án nhé!</span>';return}
 let ok;if(q.fill)ok=selected.join('|')===q.ans.join('|');else if(q.multi)ok=selected.length===q.ans.length&&q.ans.every(x=>selected.includes(x));else ok=selected[0]===q.ans;
 let msg='';
 if(ok)msg=q.correct||q.fb.ok||q.fb[selected[0]]||'Chính xác!';
 else if(q.fill)msg=(q.fb.combos&&q.fb.combos[selected.join('|')])||q.fb.bad;
 else if(q.multi){
  if(activeQuizSet===0&&index===0){
   if(selected.length===1&&selected[0]==='A')msg='Em đã nhận biết được nhiệt truyền giữa các vật, nhưng còn bỏ sót trường hợp nhiệt truyền trong cùng một vật.';
   else if(selected.length===1&&selected[0]==='B')msg='Em đã nhận biết được nhiệt truyền trong một vật, nhưng cần nhớ nhiệt còn có thể truyền giữa các vật.';
   else msg='Chọn C hoặc D: Chưa chính xác! Nhiệt truyền từ vật có nhiệt độ cao hơn sang vật có nhiệt độ thấp hơn. Nhiệt cũng có thể truyền qua các vật rắn như thìa kim loại.';
  }else if(activeQuizSet===1&&index===2){msg='Chọn dư hoặc thiếu thì đáp án hiện sai.'}
  else{msg=selected.map(x=>q.fb[x]||'').filter(Boolean).join(' ');if(!msg.trim())msg='Hãy kiểm tra số lượng và nội dung đáp án đã chọn.'}
 }else msg=q.fb[selected[0]];
 fb.innerHTML=(ok?'<span class="ok">✓ ':'<span class="bad">✗ ')+msg+'</span>';
 reviewAnswered[activeQuizSet].add(index);
 if(reviewAnswered[activeQuizSet].size===10)$('reviewFinish').style.display='block';
}
function showExpansion(which){const d=$('expansionDetail');if(which==='roof')d.innerHTML='<b>1. Vì sao mái nhà có thể được lắp thêm lớp cách nhiệt?</b><ul><li>Mái nhà, đặc biệt là mái tôn, có thể nóng lên khi tiếp xúc với ánh nắng.</li><li>Một số ngôi nhà sử dụng thêm vật liệu cách nhiệt dưới mái.</li><li>Lớp vật liệu này giúp hạn chế nhiệt truyền từ mái nhà vào không gian bên trong.</li></ul><b>Kiến thức mở rộng:</b> Vật liệu dẫn nhiệt kém được ứng dụng trong xây dựng để giúp không gian bên trong dễ chịu hơn.';else d.innerHTML='<b>2. Vì sao cửa kính của một số tòa nhà có hai lớp?</b><ul><li>Một số cửa sổ được thiết kế với hai lớp kính và khoảng không khí ở giữa.</li><li>Lớp không khí nằm giữa hai tấm kính góp phần làm chậm sự truyền nhiệt.</li><li>Thiết kế này giúp hạn chế trao đổi nhiệt giữa bên trong và bên ngoài ngôi nhà.</li></ul><b>Kiến thức mở rộng:</b> Không chỉ lựa chọn vật liệu, người ta còn có thể thiết kế cấu tạo sản phẩm để hạn chế sự truyền nhiệt.'}

// Các câu hỏi kiểm tra trong phần Học tập chỉ được trả lời một lần.
function sealLearningAttempt(group,page){
  const inputs=[...document.querySelectorAll('input[name="'+group+'"]')];
  if(!inputs.length)return;
  inputs.forEach(el=>el.disabled=true);
  state.completed.add(page); saveProgress();
  setActionText(page,'✓ Đã ghi nhận câu trả lời'); lockAction(page); enableNext(page);
}
function installSingleAttemptRules(){
  const rules=[['n1q1',8],['n1q2',9],['n1videoq1',10],['n1videoq2',10],['n2q1',12],['n2t2',13]];
  const wrapped=new Set();
  for(const [fn,group,page] of [
    ['checkN1Q1','n1q1',8],['checkN1Q2','n1q2',9],['checkN1Video','n1videoq1',10],['checkN2Q1','n2q1',12],['checkN2T2','n2t2',13]
  ]){
    if(typeof window[fn]!=='function'||wrapped.has(fn))continue;
    const original=window[fn];
    window[fn]=function(){
      const before=state.answers[group];
      original.apply(this,arguments);
      const chosen=document.querySelector('input[name="'+group+'"]:checked');
      if(chosen && before===undefined)sealLearningAttempt(group,page);
      if(fn==='checkN1Video'){
        const other=document.querySelector('input[name="n1videoq2"]:checked');
        if(chosen&&other){sealLearningAttempt('n1videoq1',10);sealLearningAttempt('n1videoq2',10)}
      }
    };
    wrapped.add(fn);
  }
}
function addBackButton(n){const sec=$('s'+n);if(!sec||n===1)return;let b=sec.querySelector('.back-btn');if(b)return;const map={22:1,23:22,24:1,25:1,2:23,3:2,6:3,7:6,8:7,9:8,10:9,11:10,12:11,13:12,14:13,16:14,17:16,18:17,21:18};const prev=map[n];if(!prev)return;b=document.createElement('button');b.className='btn secondary back-btn';b.textContent='← Quay lại';b.onclick=()=>show(prev);sec.insertBefore(b,sec.firstChild)}
function go(n){if(n===1){show(1);return}if(state.completed.has(n))show(n);else toast('Em hãy hoàn thành các trang trước đó nhé.')}
function toast(t){let x=document.getElementById('toast');if(!x){x=document.createElement('div');x.id='toast';x.style='position:fixed;left:50%;bottom:20px;transform:translateX(-50%);background:#17324d;color:white;padding:12px 16px;border-radius:12px;z-index:99;max-width:90%;text-align:center';document.body.appendChild(x)}x.textContent=t;x.style.display='block';clearTimeout(window.toastT);window.toastT=setTimeout(()=>x.style.display='none',2300)}
function saveProgress(){try{localStorage.setItem('stemProgressV10',JSON.stringify({name:state.name,studentClass:state.studentClass,completed:[...state.completed],answers:state.answers,idea:state.idea,layers:state.layers,activePage:current,attemptId:currentAttemptId}))}catch(e){}if(fbReady&&studentUid&&currentAttemptId)syncCloudProgress()}
function loadProgress(){
  try{
    const saved=localStorage.getItem('stemProgressV10');const x=saved?JSON.parse(saved):null;
    if(x){currentAttemptId=x.attemptId||makeAttemptId();state.name=x.name||'';state.studentClass=x.studentClass||'';state.completed=new Set(Array.isArray(x.completed)?x.completed:[]);Object.assign(state.answers,x.answers||{});Object.assign(state.idea,x.idea||{});Object.assign(state.layers,x.layers||{});
      const chain=[2,3,6,7,8,9,10,11,12,13,14,16,17,18];
      let previous=true;for(const page of chain){const done=previous&&isPageComplete(page);if(done)state.completed.add(page);else{state.completed.delete(page);previous=false}}
      seenLayers=new Set(Object.keys(state.layers));
      // Không tự điền tên/lớp của lượt học trước vào biểu mẫu trang chủ.
      // Tiến trình và thông tin đã lưu vẫn được khôi phục nội bộ để không mất bài khi tải lại.
      if($('studentName'))$('studentName').value='';if($('studentClass'))$('studentClass').value='';
      document.querySelectorAll('input[type=radio]').forEach(el=>{const v=state.answers[el.name];if(v!==undefined&&String(v)===el.value)el.checked=true;});
      ['n1q1','n1q2','n1videoq1','n1videoq2','n2q1','n2t2'].forEach(name=>{if(state.answers[name]!==undefined)document.querySelectorAll('input[name=\"'+name+'\"]').forEach(el=>el.disabled=true)});
      if($('ch2'))$('ch2').value=state.answers.challenge2||'';if($('n2reason'))$('n2reason').value=state.answers.n2reason||'';if($('reason'))$('reason').value=state.idea.reason||'';
      if($('knowledgeAck'))$('knowledgeAck').checked=state.answers.knowledgeAck===true;
      for(const [name,value] of [['outer',state.idea.outer],['insul',state.idea.insul],['close',state.idea.close]])if(value!==undefined){const el=[...document.querySelectorAll('input[name='+name+']')].find(x=>x.value===value);if(el)el.checked=true;}
      document.querySelectorAll('.layer').forEach(el=>{const label=el.textContent.includes('Vỏ ngoài')?'Vỏ ngoài (lớp định hình)':el.textContent.includes('Lớp giữ nhiệt')?'Lớp giữ nhiệt chính (lớp cản nhiệt)':'Lớp lót bên trong';if(state.layers[label])el.classList.add('active');});
      const savedPage=Number(x.activePage);
      if(Number.isInteger(savedPage)&&savedPage>=1&&savedPage<=screens){
        document.querySelectorAll('.screen').forEach(el=>el.classList.remove('active'));
        if($('s'+savedPage)){$('s'+savedPage).classList.add('active');current=savedPage;}
      }
      setBadges();updateStageNav();
      if(current===2)initVideo();if(current===6)initVideo2();if(current===10)initN1Video();
      if(current===21&&stageIsComplete(18))renderFinalSummary();
      addBackButton(current);syncPageControls(current);saveProgress();
    }
  }catch(e){state.name='';state.studentClass='';state.completed=new Set();state.answers={};state.idea={};state.layers={};seenLayers=new Set();}
}
initFirebase();
$('studentName')?.addEventListener('keydown',e=>{if(e.key==='Enter')start()});$('studentClass')?.addEventListener('keydown',e=>{if(e.key==='Enter')start()});loadProgress();
installSingleAttemptRules();setBadges();updateStageNav();prepareNextButtons();
