// Search the trip checklist and optionally include completed tasks.
const tasks = [
  { title: 'Pack lunch', completed: false },
  { title: 'Pack charger', completed: true },
  { title: 'Book train', completed: true },
];
const search = document.querySelector('#search');
const showCompleted = document.querySelector('#show-completed');
const list = document.querySelector('#tasks');
const empty = document.querySelector('#empty');

function visibleTasks() {
  return showCompleted.checked ? tasks : tasks.filter(task => !task.completed);
}

function renderTasks() {
  const query = search.value.trim().toLowerCase();
  const visible = visibleTasks();
  const matches = visible.filter(task => task.title.toLowerCase().includes(query));
  list.replaceChildren();
  showCompleted.parentElement.hidden = visible.length === 0;
  empty.hidden = matches.length > 0;
  for (const task of matches) {
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = task.completed;
    checkbox.addEventListener('change', () => {
      task.completed = checkbox.checked;
      if (!showCompleted.checked) renderTasks();
    });
    const label = document.createElement('label');
    label.append(checkbox, ' ' + task.title);
    const item = document.createElement('li');
    item.append(label);
    list.append(item);
  }
}

showCompleted.checked = false;
showCompleted.addEventListener('change', renderTasks);
search.addEventListener('input', renderTasks);
renderTasks();
