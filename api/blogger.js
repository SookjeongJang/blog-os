export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");

    return res.status(405).json({
      error: "GET 요청만 사용할 수 있어요."
    });
  }

  const apiKey = process.env.BLOGGER_API_KEY;
  const blogUrl = process.env.BLOGGER_BLOG_URL;

  if (!apiKey || !blogUrl) {
    return res.status(500).json({
      error: "Blogger 환경변수 설정을 확인해 주세요."
    });
  }

  try {
    // 1. 블로그 주소로 블로그 ID 찾기
    const blogEndpoint = new URL(
      "https://www.googleapis.com/blogger/v3/blogs/byurl"
    );

    blogEndpoint.searchParams.set("url", blogUrl);
    blogEndpoint.searchParams.set("key", apiKey);

    const blogResponse = await fetch(blogEndpoint);
    const blog = await blogResponse.json();

    if (!blogResponse.ok || !blog.id) {
      return res.status(502).json({
        error: "Blogger 블로그 정보를 찾지 못했어요.",
        detail: blog.error?.message || ""
      });
    }

    // 2. 발행된 게시물 불러오기
    const posts = [];
    let pageToken = "";

    do {
      const postsEndpoint = new URL(
        `https://www.googleapis.com/blogger/v3/blogs/${encodeURIComponent(blog.id)}/posts`
      );

      postsEndpoint.searchParams.set("key", apiKey);
      postsEndpoint.searchParams.set("maxResults", "50");
      postsEndpoint.searchParams.set("fetchBodies", "false");
      postsEndpoint.searchParams.set("status", "live");

      if (pageToken) {
        postsEndpoint.searchParams.set(
          "pageToken",
          pageToken
        );
      }

      const postsResponse = await fetch(postsEndpoint);
      const data = await postsResponse.json();

      if (!postsResponse.ok) {
        return res.status(502).json({
          error: "발행글을 불러오지 못했어요.",
          detail: data.error?.message || ""
        });
      }

      const items = Array.isArray(data.items)
        ? data.items
        : [];

      posts.push(
        ...items.map(item => ({
          bloggerId: item.id,
          title: item.title || "",
          publishedUrl: item.url || "",
          publishedAt: item.published || "",
          updatedAt: item.updated || "",
          labels: item.labels || [],
          status: "발행완료"
        }))
      );

      pageToken = data.nextPageToken || "";

    } while (pageToken && posts.length < 500);

    // 3. Blog OS에 결과 전달
    return res.status(200).json({
      blogId: blog.id,
      blogName: blog.name,
      blogUrl: blog.url,
      total: posts.length,
      hasMore: Boolean(pageToken),
      posts
    });

  } catch (error) {
    console.error("Blogger API error:", error.name);

    return res.status(500).json({
      error: "Blogger 연결 중 오류가 발생했어요."
    });
  }
}
