import Link from "next/link";
import UserLayout from "../../components/UserLayout";
import AnimatedIcon from "../../components/AnimatedIcon";

export default function SharesPage() {
  return <UserLayout title="Chia sẻ nội bộ" activePath="/shares">
    <section className="feature-panel internal-share-guide" aria-labelledby="internal-share-heading">
      <span className="feature-icon"><AnimatedIcon name="share" size={26} /></span>
      <div>
        <h2 id="internal-share-heading">Gửi liên kết tài liệu cho đồng nghiệp</h2>
        <p>Mở tài liệu trong kho, chọn <strong>Chia sẻ</strong> rồi sao chép liên kết nội bộ.</p>
        <p className="feature-inline"><AnimatedIcon name="lock" size={17} />Người nhận cần đăng nhập bằng tài khoản có quyền xem tài liệu.</p>
        <p>Admin quản lý các liên kết chia sẻ ra bên ngoài.</p>
        <Link className="btn-secondary feature-inline" href="/documents"><AnimatedIcon name="folder" size={18} />Mở kho tài liệu<AnimatedIcon name="arrow" size={17} /></Link>
      </div>
    </section>
  </UserLayout>;
}
