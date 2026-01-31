import { useEffect } from 'react';
import {Navigate, Route,Routes} from 'react-router-dom';
import Chatpage from './pages/Chatpage';
import LoginPage from './pages/LoginPage';
import SignUpPage from './pages/SignUpPage';  
import { useAuthStore } from './store/useAuthStore';
import PageLoader from './components/PageLoader';
import { Toaster } from 'react-hot-toast';


function App() {
const{checkAuth,isCheckingAuth,authUser}=useAuthStore();

useEffect(() => {
  checkAuth();
}, [checkAuth]);

console.log({authUser});

if (isCheckingAuth) return <PageLoader />;


  return (
     <div className="min-h-screen bg-gradient-to-br from-slate-950 via-gray-900 to-zinc-900 relative flex items-center justify-center p-4 overflow-hidden">
      {/* DECORATORS - GRID BG & GLOW SHAPES */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#2dd4bf15_1px,transparent_1px),linear-gradient(to_bottom,#2dd4bf15_1px,transparent_1px)] bg-[size:32px_32px]" />
      <div className="absolute top-1/4 -left-20 size-80 bg-emerald-500 opacity-25 blur-[120px] rounded-full" />
      <div className="absolute bottom-1/4 -right-20 size-80 bg-amber-500 opacity-20 blur-[120px] rounded-full" />
      <div className="absolute top-3/4 left-1/3 size-64 bg-teal-400 opacity-15 blur-[100px] rounded-full" />



      <Routes>
        <Route path="/" element={authUser? <Chatpage /> :<Navigate to = {"/login"} />} />
        <Route path="/login" element={!authUser ? <LoginPage /> : <Navigate to="/" />} />
        <Route path="/signup" element={!authUser ? <SignUpPage /> : <Navigate to="/" />} />
        
      </Routes>

      <Toaster />
    </div>
  );
}

export default App;