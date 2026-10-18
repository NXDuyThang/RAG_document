import AnimatedIcon from "../components/AnimatedIcon";
import ThemeControl from "../components/ThemeControl";

const features = [
  { icon: <AnimatedIcon animated name="search" size={30} />, title: "Tìm kiếm chính xác", description: "Tìm theo metadata, từ khóa hoặc ngữ nghĩa trong phạm vi tài liệu bạn được phép xem." },
  { icon: <AnimatedIcon animated name="chat" size={30} />, title: "Hỏi đáp có nguồn", description: "Nhận câu trả lời từ kho nội bộ cùng trích dẫn để đối chiếu nội dung nhanh chóng." },
  { icon: <AnimatedIcon animated name="document" size={30} />, title: "Tài liệu có cấu trúc", description: "Đọc nội dung, bảng biểu, bản gốc, tóm tắt và các tài liệu liên quan trên một giao diện." },
  { icon: <AnimatedIcon animated name="lock" size={30} />, title: "Phân quyền xuyên suốt", description: "Quyền truy cập được kiểm tra tại backend trước tìm kiếm, xem nội dung và trả trích dẫn." },
];

function DocumentLogo() {
  return <AnimatedIcon animated name="document" size={22} />;
}

export default function HomePage() {
  return <main className="landing-page">
    <header className="landing-header">
      <a className="landing-brand" href="/" aria-label="Hệ thống tài liệu nội bộ"><span><DocumentLogo /></span><strong>Hệ thống Tài liệu</strong></a>
      <nav aria-label="Điều hướng trang giới thiệu"><a href="#tinh-nang">Tính năng</a><a href="#bao-mat">Bảo mật</a><ThemeControl /><a className="landing-login-link" href="/login">Đăng nhập</a></nav>
    </header>

    <section className="landing-hero">
      <div className="landing-hero-copy">
        <span className="landing-eyebrow">KHÔNG GIAN LÀM VIỆC VỚI TÀI LIỆU</span>
        <h1>Kho tài liệu tập trung.<br /><span>Thông tin trong tầm tay.</span></h1>
        <p>Tìm kiếm, đọc và hỏi đáp về tài liệu nội bộ trong một không gian làm việc. Kết quả đi kèm nguồn để bạn dễ dàng đối chiếu.</p>
        <div className="landing-hero-actions"><a className="landing-primary-cta" href="/login">Đăng nhập hệ thống <AnimatedIcon animated name="arrow" size={20} /></a><a className="landing-secondary-cta" href="#tinh-nang">Khám phá tính năng</a></div>
        <div className="landing-assurance"><span><AnimatedIcon animated name="check" size={18} /> Tài liệu nội bộ</span><span><AnimatedIcon animated name="check" size={18} /> Trích dẫn nguồn</span><span><AnimatedIcon animated name="check" size={18} /> Kiểm soát truy cập</span></div>
      </div>

      <div className="landing-product-preview" aria-label="Minh họa giao diện tìm kiếm tài liệu">
        <div className="landing-preview-top"><span><i /><i /><i /></span><small>Kho tài liệu nội bộ</small><b>MINH HỌA</b></div>
        <div className="landing-preview-search"><AnimatedIcon animated name="search" /><span>Tìm quy trình, biểu mẫu, hướng dẫn…</span><kbd>Enter</kbd></div>
        <div className="landing-preview-body">
          <aside><span className="active">Kho tài liệu</span><span>Tìm kiếm</span><span>Hỏi đáp</span><span>Liên kết chia sẻ</span></aside>
          <div className="landing-preview-results">
            <div className="landing-preview-summary"><span>Tài liệu mẫu</span><small>Minh họa kết quả tìm kiếm</small></div>
            <article><span className="landing-file-badge">PDF</span><div><strong>Quy trình quản lý tài liệu nội bộ</strong><p>Hướng dẫn tiếp nhận, phân loại và lưu trữ tài liệu…</p><small>Cập nhật gần đây · Phiên bản 2.1</small></div></article>
            <article><span className="landing-file-badge docx">DOCX</span><div><strong>Hướng dẫn vận hành hệ thống</strong><p>Các bước thực hiện và thông tin hỗ trợ người dùng…</p><small>Tài liệu liên quan · Phiên bản 1.4</small></div></article>
          </div>
        </div>
      </div>
    </section>

    <section className="landing-section" id="tinh-nang">
      <div className="landing-section-heading"><span>NỀN TẢNG TRI THỨC TẬP TRUNG</span><h2>Một luồng làm việc xuyên suốt với tài liệu</h2><p>Từ tìm kiếm đến đọc, đối chiếu và hỏi đáp, mọi thao tác đều tôn trọng quyền hiện tại của người dùng.</p></div>
      <div className="landing-feature-grid">{features.map((feature) => <article key={feature.title}><span aria-hidden="true">{feature.icon}</span><h3>{feature.title}</h3><p>{feature.description}</p></article>)}</div>
    </section>

    <section className="landing-security" id="bao-mat">
      <div><span className="landing-security-icon" aria-hidden="true" data-icon-interaction><AnimatedIcon animated name="lock" size={36} /></span><div><small>QUYỀN TRUY CẬP RÕ RÀNG</small><h2>Đúng tài liệu. Đúng người.</h2><p>Tài liệu và kết quả hỏi đáp được hiển thị theo quyền truy cập của bạn. Đăng nhập bằng tài khoản được cấp để bắt đầu làm việc.</p></div></div>
      <a href="/login">Truy cập không gian làm việc <AnimatedIcon animated name="arrow" size={20} /></a>
    </section>

  </main>;
}
