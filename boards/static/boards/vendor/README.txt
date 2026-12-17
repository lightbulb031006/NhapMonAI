Thư viện dùng offline (K-11, đợt R5, 08/12/2026)
=================================================
Lấy nguyên từ npm registry (npm pack), không sửa nội dung. Chỉ giữ phần trang web dùng.

katex/      KaTeX 0.16.11 (MIT, katex/LICENSE)
            dist/katex.min.js, dist/katex.min.css, dist/contrib/auto-render.min.js,
            dist/fonts/*.woff2 (chỉ woff2; katex.min.css vẫn ghi cả .woff/.ttf nhưng
            trình duyệt hiện đại chọn woff2 trước nên không tải hai loại kia.
            Nếu sau này đổi sang ManifestStaticFilesStorage thì cần chép thêm .woff/.ttf.)
three/      three 0.160.0 (MIT, three/LICENSE)
            build/three.module.min.js,
            examples/jsm/controls/OrbitControls.js -> addons/controls/
            examples/jsm/renderers/CSS2DRenderer.js -> addons/renderers/
            (hai file addons chỉ import 'three', giải qua importmap trong board.html)
jspdf/      jspdf 2.5.1 (MIT, jspdf/LICENSE) dist/jspdf.umd.min.js
fonts/      @fontsource/inter 5.3.1 (OFL-1.1, LICENSE-Inter.txt): weight 400, 500, 600, 700
            @fontsource/playpen-sans 5.3.1 (OFL-1.1, LICENSE-PlaypenSans.txt): weight 200, 300, 400, 500
            Bộ ký tự latin, latin-ext, vietnamese; fonts.css tự sinh từ CSS của gói
            (giữ nguyên unicode-range), chỉ trỏ tới woff2.

CDN (jsdelivr/cdnjs) chỉ còn làm dự phòng cho KaTeX và jsPDF khi file local lỗi.
Cập nhật phiên bản: npm pack <gói>@<bản> rồi chép đúng các file trên, sửa README này.
