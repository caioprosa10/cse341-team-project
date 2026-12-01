Output videos/portfolio-screens.mp4
Set Shell "bash"
Set FontSize 15
Set Width 1280
Set Height 720
Set Padding 20
Set TypingSpeed 45ms
Set Theme "OneHalfDark"
Hide
Type "cd app && export PS1='$ ' SESSION_SECRET=video-only-secret && clear"
Enter
Sleep 1s
Hide
Type `../tapes/scene.sh title "Kizuna Rail - Final Demonstration" "Caio Palladino Da Rosa - CSE 341 Web Services" "Web services, MVC, status codes, authentication," "paging and search, and automated tests"`
Enter
Sleep 700ms
Show
Sleep 8s
Hide
Type `../tapes/scene.sh code "1. Web services: the page is a shell, the browser gets the data from the API" src/controllers/trips.js 100:107 public/js/main.js 268:281`
Enter
Sleep 700ms
Show
Sleep 15s
Hide
Type `../tapes/scene.sh code "2. MVC: route -> controller -> model" src/routes/api-routes.js 201:201 src/controllers/trips.js 38:51 src/models/trips.js 24:39`
Enter
Sleep 700ms
Show
Sleep 15s
Hide
Type `../tapes/scene.sh code "3. HTTP status codes: 201, 400 and 409 when creating a trip" src/controllers/trips.js 154:181`
Enter
Sleep 700ms
Show
Sleep 15s
Hide
Type `../tapes/scene.sh code "4. Authentication: only a signed-in admin can change trips" src/middleware/auth.js 46:56 src/routes/api-routes.js 664:664 src/routes/api-routes.js 732:733`
Enter
Sleep 700ms
Show
Sleep 15s
Hide
Type `../tapes/scene.sh code "5. Paging: page and limit become skip and limit in MongoDB" src/includes/pagination.js 53:69 src/models/trips.js 24:39`
Enter
Sleep 700ms
Show
Sleep 15s
Hide
Type `../tapes/scene.sh code "6. Filtering and search: query values become a MongoDB filter" src/includes/trip-filters.js 66:83`
Enter
Sleep 700ms
Show
Sleep 15s
Hide
Type `../tapes/scene.sh code "7. Testing: sign in as admin, call the API, check the database" tests/trips-write.test.js 28:41 tests/trips-write.test.js 109:115`
Enter
Sleep 700ms
Show
Sleep 15s
Hide
Type `../tapes/scene.sh header "8. Running the tests and ESLint"`
Enter
Sleep 700ms
Show
Sleep 1s
Type "npx vitest run tests/trips-write.test.js"
Sleep 700ms
Enter
Wait@240s /\$\s*$/
Sleep 6s
Type "npm test && npm run lint && echo 'ESLint: no errors'"
Sleep 700ms
Enter
Wait@240s /\$\s*$/
Sleep 8s
