import { Link, Navigate, Route, Routes } from "react-router-dom";
import "./App.css";
import { AuthPage } from "./pages/AuthPage";
import { EventsDashboard } from "./pages/EventsDashboard";

function SimplePage({ title }: { title: string }) {
  return (
    <main className="simple-page">
      <Link to="/">Back to events</Link>
      <h1>{title}</h1>
    </main>
  );
}

function App() {
  return (
    <Routes>
      <Route path="/" element={<EventsDashboard />} />
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/register" element={<AuthPage mode="register" />} />
      <Route path="/bookings" element={<SimplePage title="My Bookings" />} />
      <Route path="/admin" element={<SimplePage title="Admin" />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
