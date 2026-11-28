//Giriş penceresini her yerden açmak için (ör. video kartının menüsünde "Daha sonra izle"ye basan girişsiz kullanıcı).
//Pencereyi Navbar çizer ve bu olayı dinler; böylece her bileşen kendi LoginModal'ını taşımak zorunda kalmaz
export const OPEN_LOGIN_EVENT = 'watchit:open-login';

export function requestLogin() {
  window.dispatchEvent(new Event(OPEN_LOGIN_EVENT));
}
