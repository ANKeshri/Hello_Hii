import axios from 'axios';
import.meta
export const axiosInstance = axios.create({
    baseURL:import.meta.env.MODE === "development" ? 'http://localhost:5000/api' : '/api',
    withCredentials: true,
});
