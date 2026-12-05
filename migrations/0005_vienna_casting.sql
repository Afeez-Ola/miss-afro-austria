UPDATE news_posts
SET body = replace(
  body,
  'regional auditions in Vienna, Graz, Linz or Salzburg',
  'auditions in Vienna'
)
WHERE id = 'launch-2027-applications'
  AND instr(body, 'regional auditions in Vienna, Graz, Linz or Salzburg') > 0;
