import React from 'react'
import { useAuthStore } from '../store/useAuthStore';

function LoginPage() {
    const {authUser,isLoading,login}=useAuthStore();
  return (
    <div>
        <h1 className="text-3xl font-bold text-primary">Login Page</h1>
      
    </div>
  )
}

export default LoginPage
