import { Link, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/navigation/AppShell'
import { ComingSoon } from './components/ui/ComingSoon'
import { PageHeader } from './components/ui/PageHeader'
import { buttonClass } from './components/ui/styles'
import { ChangePasswordPage, LoginPage, SignupPage } from './pages/account/AccountPages'
import { BotsPage } from './pages/bots/BotsPage'
import { PlayFriendPage } from './pages/friend/PlayFriendPage'
import { FriendsPage } from './pages/friends/FriendsPage'
import { HistoryPage } from './pages/history/HistoryPage'
import { ReviewGamePage } from './pages/review/ReviewGamePage'
import { ReviewPage } from './pages/review/ReviewPage'
import { NotificationsPage } from './pages/notifications/NotificationsPage'
import { OnlineGamePage } from './pages/online/OnlineGamePage'
import { PlayOnlinePage } from './pages/online/PlayOnlinePage'
import { LocalGamePage } from './pages/game/LocalGamePage'
import { HomePage } from './pages/home/HomePage'
import { PlayPage } from './pages/play/PlayPage'
import { ProfilePage } from './pages/profile/ProfilePage'
import { SettingsPage } from './pages/settings/SettingsPage'

function NotFoundPage() {
  return (
    <>
      <PageHeader title="Page not found" description="That page doesn't exist." />
      <Link to="/" className={buttonClass()}>
        Go home
      </Link>
    </>
  )
}

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<HomePage />} />
        <Route path="play" element={<PlayPage />} />
        <Route path="play/local" element={<LocalGamePage />} />
        <Route path="play/online" element={<PlayOnlinePage />} />
        <Route path="online/:gameId" element={<OnlineGamePage />} />
        <Route path="play/friend" element={<PlayFriendPage />} />
        <Route path="bots" element={<BotsPage />} />
        <Route path="friends" element={<FriendsPage />} />
        <Route
          path="tournaments"
          element={
            <ComingSoon
              title="Tournaments"
              icon="trophy"
              access="account"
              description="Tournaments are planned for a future release."
              planned={['Registration and player limits', 'Scheduled start times', 'Pairings, brackets and standings']}
            />
          }
        />
        <Route
          path="leaderboard"
          element={
            <ComingSoon
              title="Leaderboard"
              icon="leaderboard"
              access="public"
              description="Registered players ranked by their overall rating."
              planned={['Rank, username, rating and games played', 'Real ratings from rated games only', 'Guests are never listed']}
            />
          }
        />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="history" element={<HistoryPage />} />
        <Route path="review" element={<ReviewPage />} />
        <Route path="review/:gameId" element={<ReviewGamePage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="signup" element={<SignupPage />} />
        <Route path="change-password" element={<ChangePasswordPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
