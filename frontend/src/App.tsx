import { Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import AuthPage from "./pages/Auth";
import Landing from "./pages/Landing";
import { ActionItems, AIChat, Details, Recordings } from "./pages/Library";
import LiveMeeting from "./pages/LiveMeeting";
import Overview from "./pages/Overview";
import Settings from "./pages/Settings";
import YouTubeAssistant from "./pages/YouTubeAssistant";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<AuthPage key="login" mode="login" />} />
      <Route path="/register" element={<AuthPage key="register" mode="register" />} />
      <Route path="/app" element={<Layout />}>
        <Route index element={<Overview />} />
        <Route path="live" element={<LiveMeeting />} />
        <Route path="youtube" element={<YouTubeAssistant />} />
        <Route path="recordings" element={<Recordings key="all" />} />
        <Route path="recordings/:id" element={<Details />} />
        <Route path="notes" element={<Recordings key="notes" notes />} />
        <Route path="tasks" element={<ActionItems />} />
        <Route path="chat" element={<AIChat />} />
        <Route path="settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
