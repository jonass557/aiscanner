import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import AuthShell from '../../layouts/AuthShell.jsx';
import EmailVerification from '../../components/auth/EmailVerification.jsx';
import { useAuth } from '../../context/AuthContext.jsx';

/**
 * Standalone email-verification page. After 6-digit OTP verification succeeds,
 * logs out temporary session and redirects to /login so the user logs in with email & password.
 */
export default function VerifyEmail() {
  const { isAuthenticated, user, logout } = useAuth();
  const navigate = useNavigate();

  const handleVerified = () => {
    toast.success('Email vérifié avec succès ! Connectez-vous avec votre email et votre mot de passe.');
    logout();
    navigate('/login', { replace: true });
  };

  if (!isAuthenticated) {
    return (
      <AuthShell title="Vérification de l'email">
        <div className="text-center">
          <p className="text-sm text-gray-500">
            Connectez-vous d'abord, puis saisissez le code à 6 chiffres reçu par email.
          </p>
          <Link to="/login" className="btn-primary mt-6 inline-flex">
            Se connecter
          </Link>
        </div>
      </AuthShell>
    );
  }

  if (user?.isVerified) {
    return (
      <AuthShell title="Email vérifié">
        <div className="text-center">
          <p className="text-sm text-gray-500">Votre email est déjà vérifié. 🎉</p>
          <Link to="/dashboard" className="btn-primary mt-6 inline-flex">
            Aller au tableau de bord
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Vérification de l'email">
      <EmailVerification onVerified={handleVerified} autoSend={false} />
    </AuthShell>
  );
}
