const features = [
  { icon: "⌕", title: "Tìm kiếm chính xác", description: "Tìm theo metadata, từ khóa hoặc ngữ nghĩa trong phạm vi tài liệu bạn được phép xem." },
  { icon: "✦", title: "Hỏi đáp có nguồn", description: "Nhận câu trả lời từ kho nội bộ cùng trích dẫn để đối chiếu nội dung nhanh chóng." },
  { icon: "◇", title: "Tài liệu có cấu trúc", description: "Đọc nội dung, bảng biểu, bản gốc, tóm tắt và các tài liệu liên quan trên một giao diện." },
  { icon: "◎", title: "Phân quyền xuyên suốt", description: "Quyền truy cập được kiểm tra tại backend trước tìm kiếm, xem nội dung và trả trích dẫn." },
];

function DocumentLogo() {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h5" /></svg>;
}

export default function HomePage() {
  return <main className="landing-page">
    <header className="landing-header">
      <a className="landing-brand" href="/" aria-label="Hệ thống tài liệu nội bộ"><span><DocumentLogo /></span><strong>Hệ thống Tài liệu</strong></a>
      <nav aria-label="Điều hướng trang giới thiệu"><a href="#tinh-nang">Tính năng</a><a href="#bao-mat">Bảo mật</a><a className="landing-login-link" href="/login">Đăng nhập</a></nav>
    </header>

    <section className="landing-hero">
      <div className="landing-hero-copy">
        <span className="landing-eyebrow">KHÔNG GIAN LÀM VIỆC VỚI TÀI LIỆU</span>
        <h1>Kho tài liệu tập trung.<br /><span>Thông tin trong tầm tay.</span></h1>
        <p>Tìm kiếm, đọc và hỏi đáp về tài liệu nội bộ trong một không gian làm việc. Kết quả đi kèm nguồn để bạn dễ dàng đối chiếu.</p>
        <div className="landing-hero-actions"><a className="landing-primary-cta" href="/login">Đăng nhập hệ thống <span aria-hidden="true">→</span></a><a className="landing-secondary-cta" href="#tinh-nang">Khám phá tính năng</a></div>
        <div className="landing-assurance"><span>✓ Tài liệu nội bộ</span><span>✓ Trích dẫn nguồn</span><span>✓ Kiểm soát truy cập</span></div>
      </div>

      <div className="landing-product-preview" aria-label="Minh họa giao diện tìm kiếm tài liệu">
        <div className="landing-preview-top"><span><i /><i /><i /></span><small>Kho tài liệu nội bộ</small><b>MINH HỌA</b></div>
        <div className="landing-preview-search"><span aria-hidden="true">⌕</span><span>Tìm quy trình, biểu mẫu, hướng dẫn…</span><kbd>Enter</kbd></div>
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
      <div><span className="landing-security-icon" aria-hidden="true">⌾</span><div><small>QUYỀN TRUY CẬP RÕ RÀNG</small><h2>Đúng tài liệu. Đúng người.</h2><p>Tài liệu và kết quả hỏi đáp được hiển thị theo quyền truy cập của bạn. Đăng nhập bằng tài khoản được cấp để bắt đầu làm việc.</p></div></div>
      <a href="/login">Truy cập không gian làm việc <span aria-hidden="true">→</span></a>
    </section>

    <footer className="landing-footer"><a className="landing-brand" href="/"><span><DocumentLogo /></span><strong>Hệ thống Tài liệu</strong></a><p>Kho tri thức nội bộ dành cho doanh nghiệp.</p><a href="/login">Đăng nhập</a></footer>
  </main>;
}
