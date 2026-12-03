import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { API_BASE_URL } from '../config/api';
import useCountdown from './useCountdown';
import { passwordError } from '../utils/password';
import { waitForCodeDelivery } from '../utils/codeDelivery';
import { getStoredUser, storeUser } from '../utils/auth';

const USERNAME_REGEX = /^[a-z0-9][a-z0-9._-]{1,8}[a-z0-9]$/;

const authHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });
const errorText = (error, fallback) => {
  const data = error.response?.data;
  if (typeof data === 'string' && data.trim()) return data;
  return data?.message || (error.response ? fallback : 'Không thể kết nối đến máy chủ.');
};

/**
 * Toàn bộ xử lý của trang Cài đặt tài khoản (hồ sơ, ảnh đại diện, đổi mật khẩu 2 bước).
 * Dùng chung cho trang du khách (components/Profile) và trang trong portal (pages/portal/PortalSettings).
 */
export default function useAccountSettings() {
  const navigate = useNavigate();
  const [user, setUser] = useState(() => (localStorage.getItem('token') ? getStoredUser() : null));
  const [activeTab, setActiveTab] = useState('info'); // 'info' hoặc 'password'
  
  const [formData, setFormData] = useState(() => ({
    fullName: user?.fullName || '',
    phoneNumber: user?.phoneNumber || '',
    username: user?.username || '',
  }));
  const [passwordData, setPasswordData] = useState({ oldPassword: '', newPassword: '', confirmPassword: '' });
  
  const [message, setMessage] = useState({ type: '', text: '' });
  const [isLoading, setIsLoading] = useState(false);

  // Đổi mật khẩu: 'form' (nhập mật khẩu) -> 'code' (nhập mã gửi về email)
  const [passwordStep, setPasswordStep] = useState('form');
  const [passwordCode, setPasswordCode] = useState('');
  const [codeEmail, setCodeEmail] = useState('');
  const [resending, setResending] = useState(false);
  const [resendIn, startResendCountdown] = useCountdown(0);

  useEffect(() => {
    const token = localStorage.getItem('token');
    const parsedUser = token ? getStoredUser() : null;

    if (!parsedUser) {
      navigate('/login');
      return;
    }

    // localStorage chỉ lưu id/email/fullName/role lúc đăng nhập,
    // nên tải hồ sơ đầy đủ (số điện thoại, username...) từ server.
    axios
      .get(`${API_BASE_URL}/api/users/profile`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      .then((res) => {
        const data = res.data || {};
        const merged = {
          ...parsedUser,
          fullName: data.fullName ?? parsedUser.fullName,
          phoneNumber: data.phoneNumber ?? parsedUser.phoneNumber ?? '',
          username: data.username ?? parsedUser.username ?? '',
          avatar: data.avatar ?? parsedUser.avatar
        };
        storeUser(merged);
        setUser(merged);
        setFormData({
          fullName: merged.fullName || '',
          phoneNumber: merged.phoneNumber || '',
          username: merged.username || ''
        });
      })
      .catch((error) => {
        // Lỗi 401 đã được interceptor ở axiosClient xử lý (chuyển về trang đăng nhập)
        if (error.response?.status === 401) return;
        setMessage({ type: 'error', text: 'Không tải được thông tin mới nhất. Hãy tải lại trang trước khi chỉnh sửa.' });
      });
  }, [navigate]);

  const handleUpdateInfo = async (e) => {
    e.preventDefault();
    setMessage({ type: '', text: '' });

    const username = formData.username.trim().toLowerCase();
    if (!USERNAME_REGEX.test(username)) {
      setMessage({
        type: 'error',
        text: 'Username dài 3–10 ký tự, chỉ gồm chữ thường, số và . _ - ; phải bắt đầu và kết thúc bằng chữ hoặc số (không có khoảng trắng).'
      });
      return;
    }

    setIsLoading(true);
    try {
      const token = localStorage.getItem('token');
      await axios.put(
        `${API_BASE_URL}/api/users/profile`,
        { ...formData, username },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      const updatedUser = { ...user, fullName: formData.fullName, phoneNumber: formData.phoneNumber, username };
      storeUser(updatedUser);
      setUser(updatedUser);
      setFormData((prev) => ({ ...prev, username }));
      setMessage({ type: 'success', text: 'Cập nhật thông tin thành công' });
    } catch (error) {
      setMessage({ type: 'error', text: errorText(error, 'Có lỗi xảy ra khi cập nhật.') });
    } finally {
      setIsLoading(false);
    }
  };

  // Đổi mật khẩu 2 bước: (1) nhập mật khẩu cũ + mới -> gửi mã về email, (2) nhập đúng mã mới đổi

  // Email mã được gửi ở nền. Gửi lỗi thì yêu cầu đổi mật khẩu đã bị hủy: quay lại form (còn giữ mật khẩu đã nhập)
  const [deliveryId, setDeliveryId] = useState(null);
  useEffect(() => {
    if (!deliveryId) return undefined;
    const controller = new AbortController();
    waitForCodeDelivery(deliveryId, controller.signal).then((result) => {
      if (!result || controller.signal.aborted) return;
      if (result.status !== 'FAILED') {
        // chỉ thay dòng "Đang gửi mã...", không đè thông báo khác hiện ra sau đó
        setMessage((current) => (current.text.startsWith('Đang gửi mã') ? { type: 'success', text: result.message } : current));
        return;
      }
      setPasswordStep('form');
      setPasswordCode('');
      setMessage({ type: 'error', text: result.message });
      startResendCountdown(0);
    });
    return () => controller.abort();
  }, [deliveryId, startResendCountdown]);

  const handleChangePassword = async (e) => {
    e.preventDefault();
    const pwError = passwordError(passwordData.newPassword);
    if (pwError) {
      setMessage({ type: 'error', text: pwError });
      return;
    }
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      setMessage({ type: 'error', text: 'Mật khẩu xác nhận không khớp' });
      return;
    }

    setIsLoading(true);
    setMessage({ type: '', text: '' });

    try {
      const { data } = await axios.post(`${API_BASE_URL}/api/users/change-password/request`,
        { oldPassword: passwordData.oldPassword, newPassword: passwordData.newPassword },
        { headers: authHeaders() }
      );
      setPasswordStep('code');
      setPasswordCode('');
      setCodeEmail(data?.email || user.email);
      startResendCountdown(data?.resendAfterSeconds || 60);
      setDeliveryId(data?.deliveryId || null);
    } catch (error) {
      setMessage({ type: 'error', text: errorText(error, 'Không gửi được mã xác nhận.') });
      startResendCountdown(Number(errorText(error, '').match(/(\d+)\s*giây/)?.[1] || 0));
    } finally {
      setIsLoading(false);
    }
  };

  const confirmPasswordChange = async (code = passwordCode) => {
    if (isLoading) return;
    if (code.length !== 6) {
      setMessage({ type: 'error', text: 'Vui lòng nhập đủ 6 chữ số.' });
      return;
    }
    setIsLoading(true);
    setMessage({ type: '', text: '' });
    try {
      const { data } = await axios.post(`${API_BASE_URL}/api/users/change-password/confirm`, { code }, { headers: authHeaders() });
      // Các phiên cũ bị vô hiệu sau khi đổi mật khẩu: phiên hiện tại dùng token mới
      if (data?.token) localStorage.setItem('token', data.token);
      setMessage({ type: 'success', text: `Đã đổi mật khẩu. Email thông báo đã được gửi tới ${codeEmail}.` });
      setPasswordData({ oldPassword: '', newPassword: '', confirmPassword: '' });
      setPasswordStep('form');
      setPasswordCode('');
      startResendCountdown(0);
    } catch (error) {
      setMessage({ type: 'error', text: errorText(error, 'Xác nhận thất bại.') });
      setPasswordCode('');
    } finally {
      setIsLoading(false);
    }
  };

  // ---------------- Ảnh đại diện ----------------
  const avatarInputRef = useRef(null);
  const [avatarBusy, setAvatarBusy] = useState(false);

  const saveAvatar = (avatar) => {
    const merged = { ...user, avatar: avatar || null };
    setUser(merged);
    storeUser(merged);
  };

  const handleAvatarFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { setMessage({ type: 'error', text: 'Vui lòng chọn một tệp ảnh.' }); return; }
    if (file.size > 5 * 1024 * 1024) { setMessage({ type: 'error', text: 'Ảnh đại diện tối đa 5MB.' }); return; }
    setAvatarBusy(true);
    setMessage({ type: '', text: '' });
    try {
      const form = new FormData();
      form.append('file', file);
      const { data } = await axios.post(`${API_BASE_URL}/api/users/avatar`, form, { headers: authHeaders() });
      saveAvatar(data?.avatar);
      setMessage({ type: 'success', text: 'Đã cập nhật ảnh đại diện.' });
    } catch (error) {
      setMessage({ type: 'error', text: errorText(error, 'Không tải được ảnh lên. Vui lòng thử lại.') });
    } finally {
      setAvatarBusy(false);
    }
  };

  const removeAvatar = async () => {
    setAvatarBusy(true);
    setMessage({ type: '', text: '' });
    try {
      await axios.delete(`${API_BASE_URL}/api/users/avatar`, { headers: authHeaders() });
      saveAvatar(null);
      setMessage({ type: 'success', text: 'Đã gỡ ảnh đại diện.' });
    } catch (error) {
      setMessage({ type: 'error', text: errorText(error, 'Không gỡ được ảnh đại diện.') });
    } finally {
      setAvatarBusy(false);
    }
  };

  const resendPasswordCode = async () => {
    if (resending || resendIn > 0) return;
    setResending(true);
    setMessage({ type: '', text: '' });
    try {
      const { data } = await axios.post(`${API_BASE_URL}/api/users/change-password/resend`, {}, { headers: authHeaders() });
      setPasswordCode('');
      setMessage({ type: 'success', text: data?.message || 'Đang gửi mã xác nhận mới.' });
      startResendCountdown(data?.resendAfterSeconds || 60);
      setDeliveryId(data?.deliveryId || null);
    } catch (error) {
      const text = errorText(error, 'Không gửi lại được mã.');
      setMessage({ type: 'error', text });
      startResendCountdown(Number(text.match(/(\d+)\s*giây/)?.[1] || 0));
    } finally {
      setResending(false);
    }
  };

  const cancelPasswordChange = () => {
    setDeliveryId(null);
    setPasswordStep('form');
    setPasswordCode('');
    setMessage({ type: '', text: '' });
  };

  const changeTab = (tab) => {
    setActiveTab(tab);
    setMessage({ type: '', text: '' });
  };

  const editPasswordCode = (value) => {
    setPasswordCode(value);
    if (message.type === 'error') setMessage({ type: '', text: '' });
  };

  return {
    user, activeTab, changeTab, message, isLoading,
    formData, setFormData, handleUpdateInfo,
    avatarInputRef, avatarBusy, handleAvatarFile, removeAvatar,
    passwordData, setPasswordData, passwordStep, passwordCode, editPasswordCode, codeEmail,
    handleChangePassword, confirmPasswordChange, cancelPasswordChange, resendPasswordCode, resending, resendIn,
  };
}
